import { Router } from 'express';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { emitRealtime } from '../realtime.js';
import { nextQuestion } from '../services/aiClient.js';
import { createReportFromTranscript } from '../services/reports.js';
import { transcribeAndTranslate } from '../services/bhashini.js';
import { normalizePhone } from '../services/phone.js';
import { downloadProviderRecording, hangup, recordTurn, say, twiml } from '../services/voice.js';

export const voiceRouter = Router();

function cleanPhone(phone) {
  return normalizePhone(phone);
}

function xml(res, body) {
  res.type('text/xml').send(body);
}

async function findAshaByPhone(phone) {
  const result = await query(
    `SELECT aw.*, v.name AS village_name
     FROM asha_workers aw
     LEFT JOIN villages v ON v.id = aw.village_id
     WHERE aw.phone = $1 AND aw.is_active = true`,
    [phone]
  );
  return result.rows[0] || null;
}

async function loadSession(sessionId) {
  const result = await query(
    `SELECT cs.*, aw.phone, aw.name, aw.district, aw.village_id, v.name AS village_name
     FROM call_sessions cs
     LEFT JOIN asha_workers aw ON aw.id = cs.asha_worker_id
     LEFT JOIN villages v ON v.id = aw.village_id
     WHERE cs.id = $1`,
    [sessionId]
  );
  return result.rows[0] || null;
}

async function fullTranscript(sessionId) {
  const result = await query(
    `SELECT transcript_text
     FROM transcripts
     WHERE call_session_id = $1
     ORDER BY turn_index ASC, created_at ASC`,
    [sessionId]
  );
  return result.rows.map((row) => row.transcript_text).join('\n');
}

async function saveTranscript({ sessionId, recordingUrl, language, transcript, turnIndex }) {
  await query(
    `INSERT INTO transcripts(call_session_id, provider_recording_url, language, transcript_text, turn_index)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionId, recordingUrl || null, language, transcript, turnIndex]
  );
}

async function finishSession(session, transcript) {
  const ashaWorker = session.asha_worker_id
    ? {
        id: session.asha_worker_id,
        phone: session.phone,
        name: session.name,
        district: session.district,
        village_id: session.village_id,
        village_name: session.village_name
      }
    : null;
  const result = await createReportFromTranscript({
    ashaWorker,
    transcript,
    sourceCallSid: session.call_sid,
    explicitVillage: session.collected?.village_name || session.village_name,
    explicitDistrict: session.collected?.district || session.district
  });
  await query('UPDATE call_sessions SET status = $1, ended_at = now() WHERE id = $2', ['completed', session.id]);
  emitRealtime('call:status', {
    session_id: session.id,
    status: 'completed',
    report_id: result.report.id,
    asha_worker_id: session.asha_worker_id
  });
  return result;
}

async function nextTurnTwiml(session, transcript, turnIndex) {
  const decision = await nextQuestion({ transcript, slots: session.collected || {} });
  await query('UPDATE call_sessions SET collected = $1 WHERE id = $2', [decision.slots || {}, session.id]);
  if (decision.done || turnIndex >= 8) {
    await finishSession({ ...session, collected: decision.slots || session.collected }, transcript);
    return twiml(say('Thank you. Your health report has been translated, analyzed, and sent to the PHC dashboard.'), hangup());
  }
  return twiml(say(decision.question), recordTurn(session.id, turnIndex + 1));
}

voiceRouter.all('/twilio/incoming', async (req, res, next) => {
  try {
    const fromPhone = cleanPhone(req.body.From || req.query.From);
    const callSid = req.body.CallSid || req.query.CallSid || null;
    const asha = await findAshaByPhone(fromPhone);
    if (!asha) {
      emitRealtime('call:status', { status: 'rejected', from_phone: fromPhone, reason: 'unregistered' });
      return xml(
        res,
        twiml(
          say('Namaste. This mobile number is not registered as an ASHA worker in Spandana. Please login once on the website or contact the PHC admin.'),
          hangup()
        )
      );
    }

    const session = await query(
      `INSERT INTO call_sessions(provider, call_sid, from_phone, asha_worker_id, language)
       VALUES ('twilio', $1, $2, $3, $4)
       RETURNING *`,
      [callSid, fromPhone, asha.id, asha.language || config.voiceDefaultLanguage]
    );
    emitRealtime('call:status', {
      session_id: session.rows[0].id,
      status: 'started',
      asha_worker_id: asha.id,
      asha_name: asha.name
    });

    const decision = await nextQuestion({ transcript: '', slots: { language: asha.language, village_name: asha.village_name, district: asha.district } });
    await query('UPDATE call_sessions SET collected = $1 WHERE id = $2', [decision.slots || {}, session.rows[0].id]);
    return xml(
      res,
      twiml(
        say('Namaste. Please report patient health condition. You may speak in Kannada, Hindi, or English. Press hash after each answer.'),
        say(decision.question || 'Please describe the symptoms, duration, age, and village name.'),
        recordTurn(session.rows[0].id, 1)
      )
    );
  } catch (error) {
    next(error);
  }
});

voiceRouter.post('/twilio/answer', async (req, res, next) => {
  const sessionId = req.query.sessionId;
  const turnIndex = Number(req.query.turn || 1);
  try {
    const session = await loadSession(sessionId);
    if (!session || session.status === 'completed') {
      return xml(res, twiml(say('This call session is already complete. Thank you.'), hangup()));
    }

    const recordingUrl = req.body.RecordingUrl;
    if (!recordingUrl) {
      return xml(res, twiml(say('I could not hear the answer. Please say it again after the beep.'), recordTurn(session.id, turnIndex)));
    }

    emitRealtime('call:status', { session_id: session.id, status: 'transcribing', turn: turnIndex });
    const audio = await downloadProviderRecording(recordingUrl, 'twilio');
    const { englishTranscript, language } = await transcribeAndTranslate(audio.buffer, session.language, audio.audioFormat);
    await saveTranscript({
      sessionId: session.id,
      recordingUrl: audio.mediaUrl,
      language,
      transcript: englishTranscript,
      turnIndex
    });

    const transcript = await fullTranscript(session.id);
    emitRealtime('transcript:new', { session_id: session.id, turn: turnIndex, transcript: englishTranscript });
    const freshSession = await loadSession(session.id);
    const response = await nextTurnTwiml(freshSession, transcript, turnIndex);
    return xml(res, response);
  } catch (error) {
    await query('UPDATE call_sessions SET status = $1, ended_at = now() WHERE id = $2', ['failed', sessionId]).catch(() => {});
    emitRealtime('call:status', { session_id: sessionId, status: 'failed', error: error.message });
    return xml(
      res,
      twiml(say('Sorry. Spandana could not process this answer right now. Please try the call again after a few minutes.'), hangup())
    );
  }
});

voiceRouter.post('/exotel/recording', async (req, res, next) => {
  try {
    const fromPhone = cleanPhone(req.body.CallFrom || req.body.From || req.body.callfrom);
    const recordingUrl = req.body.RecordingUrl || req.body.recording_url || req.body.AudioUrl;
    const callSid = req.body.CallSid || req.body.CallUUID || null;
    const asha = await findAshaByPhone(fromPhone);
    if (!asha) return res.status(403).json({ error: 'ASHA worker mobile number is not registered' });
    if (!recordingUrl) return res.status(400).json({ error: 'RecordingUrl is required' });

    const session = await query(
      `INSERT INTO call_sessions(provider, call_sid, from_phone, asha_worker_id, language)
       VALUES ('exotel', $1, $2, $3, $4)
       RETURNING *`,
      [callSid, fromPhone, asha.id, asha.language || config.voiceDefaultLanguage]
    );
    const audio = await downloadProviderRecording(recordingUrl, 'exotel');
    const { englishTranscript, language } = await transcribeAndTranslate(audio.buffer, asha.language || config.voiceDefaultLanguage, audio.audioFormat);
    await saveTranscript({
      sessionId: session.rows[0].id,
      recordingUrl: audio.mediaUrl,
      language,
      transcript: englishTranscript,
      turnIndex: 1
    });
    const result = await finishSession(
      { ...session.rows[0], phone: asha.phone, name: asha.name, district: asha.district, village_id: asha.village_id, village_name: asha.village_name },
      englishTranscript
    );
    res.json({ status: 'saved', report: result.report, prediction: result.prediction });
  } catch (error) {
    next(error);
  }
});

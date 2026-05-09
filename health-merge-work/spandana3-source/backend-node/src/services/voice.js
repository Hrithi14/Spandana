import axios from 'axios';
import { config } from '../config.js';

export function xmlEscape(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function absoluteUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${config.publicBaseUrl.replace(/\/$/, '')}${cleanPath}`;
}

export function twiml(...verbs) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${verbs.join('')}</Response>`;
}

export function say(text) {
  return `<Say language="en-IN" voice="alice">${xmlEscape(text)}</Say>`;
}

export function hangup() {
  return '<Hangup />';
}

export function recordTurn(sessionId, turnIndex) {
  const action = xmlEscape(absoluteUrl(`/api/voice/twilio/answer?sessionId=${sessionId}&turn=${turnIndex}`));
  return `<Record action="${action}" method="POST" maxLength="${config.voiceTurnMaxSeconds}" finishOnKey="#" playBeep="true" trim="trim-silence" />`;
}

export function twilioRecordingMediaUrl(recordingUrl) {
  if (!recordingUrl) return '';
  if (/\.(wav|mp3)$/i.test(recordingUrl)) return recordingUrl;
  return `${recordingUrl}.wav`;
}

export async function downloadProviderRecording(recordingUrl, provider = 'twilio') {
  const mediaUrl = provider === 'twilio' ? twilioRecordingMediaUrl(recordingUrl) : recordingUrl;
  const response = await axios.get(mediaUrl, {
    responseType: 'arraybuffer',
    timeout: 45000,
    auth:
      provider === 'twilio' && config.twilioAccountSid && config.twilioAuthToken
        ? { username: config.twilioAccountSid, password: config.twilioAuthToken }
        : undefined
  });
  const audioFormat = /\.mp3$/i.test(mediaUrl) ? 'mp3' : 'wav';
  return { buffer: Buffer.from(response.data), audioFormat, mediaUrl };
}

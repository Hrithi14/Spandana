import axios from 'axios';
import { config } from '../config.js';

const languageAliases = new Map([
  ['english', 'en'],
  ['en-in', 'en'],
  ['hindi', 'hi'],
  ['hi-in', 'hi'],
  ['kannada', 'kn'],
  ['kan', 'kn'],
  ['kn-in', 'kn']
]);

function normalizeLanguage(language) {
  if (!language) return config.voiceDefaultLanguage;
  const clean = String(language).trim().toLowerCase().replace('_', '-');
  return languageAliases.get(clean) || clean.split('-')[0];
}

function bhashiniHeaders() {
  const headers = {
    Authorization: config.bhashiniApiKey,
    'Content-Type': 'application/json'
  };
  if (config.bhashiniUserId) headers.userID = config.bhashiniUserId;
  return headers;
}

function firstPipelineValue(data, keys) {
  for (const response of data?.pipelineResponse || []) {
    for (const output of response?.output || []) {
      for (const key of keys) {
        const value = output?.[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
    }
  }
  return '';
}

export async function transcribeAudioBuffer(audioBuffer, language, audioFormat = 'wav') {
  if (!config.bhashiniApiKey) {
    throw new Error('BHASHINI_API_KEY is required for real voice transcription.');
  }

  const sourceLanguage = normalizeLanguage(language);
  const payload = {
    pipelineTasks: [
      {
        taskType: 'asr',
        config: {
          language: { sourceLanguage },
          serviceId: config.bhashiniAsrServiceId,
          audioFormat
        }
      }
    ],
    inputData: {
      input: [{ source: null }],
      audio: [{ audioContent: Buffer.from(audioBuffer).toString('base64') }]
    }
  };

  const { data } = await axios.post(config.bhashiniBaseUrl, payload, {
    headers: bhashiniHeaders(),
    timeout: 45000
  });
  const text = firstPipelineValue(data, ['source', 'text', 'transcript']);
  if (!text) throw new Error('Bhashini ASR returned an empty transcript.');
  return text;
}

export async function translateToEnglish(text, language) {
  const sourceLanguage = normalizeLanguage(language);
  if (!text?.trim() || sourceLanguage === 'en') return text?.trim() || '';
  if (!config.bhashiniApiKey) {
    throw new Error('BHASHINI_API_KEY is required for real translation.');
  }

  const payload = {
    pipelineTasks: [
      {
        taskType: 'translation',
        config: {
          language: { sourceLanguage, targetLanguage: 'en' },
          serviceId: config.bhashiniTranslationServiceId
        }
      }
    ],
    inputData: { input: [{ source: text }] }
  };

  const { data } = await axios.post(config.bhashiniBaseUrl, payload, {
    headers: bhashiniHeaders(),
    timeout: 45000
  });
  return firstPipelineValue(data, ['target', 'translation', 'source']) || text;
}

export async function transcribeAndTranslate(audioBuffer, language, audioFormat = 'wav') {
  const transcript = await transcribeAudioBuffer(audioBuffer, language, audioFormat);
  const englishTranscript = await translateToEnglish(transcript, language);
  return { transcript, englishTranscript, language: normalizeLanguage(language) };
}

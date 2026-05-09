import dotenv from 'dotenv';

dotenv.config();

function numberEnv(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: numberEnv('PORT', 4100),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'replace-with-long-random-secret',
  databaseUrl: process.env.DATABASE_URL || (process.env.NODE_ENV === 'production' ? '' : 'sqlite://./data/spandana.sqlite'),
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:9000',
  commonHealthNumber: process.env.COMMON_HEALTH_NUMBER || process.env.TWILIO_PHONE_NUMBER || '',
  voiceProvider: process.env.VOICE_PROVIDER || 'twilio',
  voiceDefaultLanguage: process.env.VOICE_DEFAULT_LANGUAGE || 'kn',
  voiceTurnMaxSeconds: numberEnv('VOICE_TURN_MAX_SECONDS', 35),
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioPhoneNumber: process.env.TWILIO_PHONE_NUMBER || '',
  twilioSmsFrom: process.env.TWILIO_SMS_FROM || process.env.TWILIO_PHONE_NUMBER || '',
  fast2smsApiKey: process.env.FAST2SMS_API_KEY || '',
  fast2smsSenderId: process.env.FAST2SMS_SENDER_ID || 'SPNDNA',
  phcOfficerPhone: process.env.PHC_OFFICER_PHONE || '',
  bhashiniApiKey: process.env.BHASHINI_API_KEY || '',
  bhashiniBaseUrl: process.env.BHASHINI_BASE_URL || 'https://api.dhruva.ai4bharat.org/services/inference/pipeline',
  bhashiniAsrServiceId: process.env.BHASHINI_ASR_SERVICE_ID || 'ai4bharat/conformer-multilingual',
  bhashiniTranslationServiceId: process.env.BHASHINI_TRANSLATION_SERVICE_ID || 'ai4bharat/indictrans-v2-all-gpu--t4',
  bhashiniTtsServiceId: process.env.BHASHINI_TTS_SERVICE_ID || '',
  bhashiniUserId: process.env.BHASHINI_USER_ID || '',
  outbreakThreshold: numberEnv('OUTBREAK_THRESHOLD', 5),
  otpTtlMinutes: numberEnv('OTP_TTL_MINUTES', 10)
};

export function requireProductionSecrets() {
  if (config.nodeEnv !== 'production') return;
  const missing = [];
  if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.commonHealthNumber) missing.push('COMMON_HEALTH_NUMBER');
  if (!config.publicBaseUrl) missing.push('PUBLIC_BASE_URL');
  if (!config.bhashiniApiKey) missing.push('BHASHINI_API_KEY');
  if (config.voiceProvider === 'twilio' && (!config.twilioAccountSid || !config.twilioAuthToken)) {
    missing.push('TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN');
  }
  if (missing.length) {
    throw new Error(`Missing production configuration: ${missing.join(', ')}`);
  }
}

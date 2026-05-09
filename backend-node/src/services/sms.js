import axios from 'axios';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { normalizePhone } from './phone.js';

async function logSms({ recipientPhone, recipientType, message, provider, providerMessageId, status, error }) {
  await query(
    `INSERT INTO sms_logs(recipient_phone, recipient_type, message, provider, provider_message_id, status, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [recipientPhone, recipientType, message, provider, providerMessageId || null, status, error || null]
  );
}

export async function sendSms(recipientPhone, message, recipientType = 'asha_worker') {
  recipientPhone = normalizePhone(recipientPhone);
  if (!recipientPhone) return { status: 'skipped', provider: 'none' };

  if (config.twilioAccountSid && config.twilioAuthToken && config.twilioSmsFrom) {
    try {
      const body = new URLSearchParams({
        To: recipientPhone,
        From: config.twilioSmsFrom,
        Body: message
      });
      const url = `https://api.twilio.com/2010-04-01/Accounts/${config.twilioAccountSid}/Messages.json`;
      const { data } = await axios.post(url, body, {
        auth: { username: config.twilioAccountSid, password: config.twilioAuthToken },
        timeout: 15000
      });
      await logSms({
        recipientPhone,
        recipientType,
        message,
        provider: 'twilio',
        providerMessageId: data.sid,
        status: data.status || 'sent'
      });
      return { status: data.status || 'sent', provider: 'twilio', id: data.sid };
    } catch (error) {
      await logSms({
        recipientPhone,
        recipientType,
        message,
        provider: 'twilio',
        status: 'failed',
        error: error.response?.data?.message || error.message
      });
      throw error;
    }
  }

  if (config.fast2smsApiKey) {
    try {
      const { data } = await axios.post(
        'https://www.fast2sms.com/dev/bulkV2',
        {
          route: 'q',
          message,
          numbers: recipientPhone.replace(/^\+91/, ''),
          sender_id: config.fast2smsSenderId
        },
        {
          headers: { authorization: config.fast2smsApiKey },
          timeout: 15000
        }
      );
      await logSms({
        recipientPhone,
        recipientType,
        message,
        provider: 'fast2sms',
        providerMessageId: data.request_id,
        status: data.return ? 'sent' : 'submitted'
      });
      return { status: 'sent', provider: 'fast2sms', id: data.request_id };
    } catch (error) {
      await logSms({
        recipientPhone,
        recipientType,
        message,
        provider: 'fast2sms',
        status: 'failed',
        error: error.response?.data?.message || error.message
      });
      throw error;
    }
  }

  if (config.nodeEnv === 'production') {
    throw new Error('Configure Twilio SMS or Fast2SMS before sending production SMS.');
  }

  await logSms({
    recipientPhone,
    recipientType,
    message,
    provider: 'console',
    status: 'printed'
  });
  console.log(`[SMS:${recipientType}] ${recipientPhone}: ${message}`);
  return { status: 'printed', provider: 'console' };
}

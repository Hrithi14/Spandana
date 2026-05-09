import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import { synthesizeSpeech } from '../services/tts.js';

export const ttsRouter = Router();

ttsRouter.post('/report', authRequired, async (req, res, next) => {
  try {
    const result = await synthesizeSpeech(req.body.text, req.body.language);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Spandana-TTS-Voice', result.voice);
    res.send(result.buffer);
  } catch (error) {
    next(error);
  }
});

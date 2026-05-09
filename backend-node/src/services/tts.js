import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import axios from 'axios';
import WebSocket from 'ws';
import { config } from '../config.js';

const EDGE_TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const EDGE_CHROMIUM_FULL_VERSION = '143.0.3650.75';
const EDGE_CHROMIUM_MAJOR_VERSION = EDGE_CHROMIUM_FULL_VERSION.split('.')[0];
const EDGE_SEC_MS_GEC_VERSION = `1-${EDGE_CHROMIUM_FULL_VERSION}`;
const WINDOWS_EPOCH_SECONDS = 11644473600;

const languageAliases = new Map([
  ['english', 'en-IN'],
  ['en', 'en-IN'],
  ['en-in', 'en-IN'],
  ['hindi', 'hi-IN'],
  ['hi', 'hi-IN'],
  ['hi-in', 'hi-IN'],
  ['kannada', 'kn-IN'],
  ['kn', 'kn-IN'],
  ['kn-in', 'kn-IN']
]);

function normalizeVoiceLanguage(language) {
  const clean = String(language || config.voiceDefaultLanguage || 'en-IN').trim().toLowerCase().replace('_', '-');
  return languageAliases.get(clean) || clean;
}

function bhashiniLanguage(language) {
  return normalizeVoiceLanguage(language).split('-')[0];
}

function bhashiniTtsServiceId(language) {
  if (config.bhashiniTtsServiceId) return config.bhashiniTtsServiceId;
  const sourceLanguage = bhashiniLanguage(language);
  if (['kn', 'ml', 'ta', 'te'].includes(sourceLanguage)) return 'ai4bharat/indic-tts-coqui-dravidian-gpu--t4';
  if (['hi', 'mr', 'as', 'bn', 'gu', 'or', 'raj', 'pa'].includes(sourceLanguage)) return 'ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4';
  if (['en', 'mni', 'brx'].includes(sourceLanguage)) return 'ai4bharat/indic-tts-coqui-misc-gpu--t4';
  return 'Bhashini/IITM/TTS';
}

function xmlEscape(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function edgeVoice(language) {
  const sourceLanguage = normalizeVoiceLanguage(language);
  const base = sourceLanguage.split('-')[0];
  if (base === 'hi') return { lang: 'hi-IN', name: 'hi-IN-SwaraNeural' };
  if (base === 'kn') return { lang: 'kn-IN', name: 'kn-IN-SapnaNeural' };
  return { lang: 'en-IN', name: 'en-IN-NeerjaNeural' };
}

function generateEdgeSecMsGec() {
  let ticks = Math.floor(Date.now() / 1000) + WINDOWS_EPOCH_SECONDS;
  ticks -= ticks % 300;
  const windowsFileTime = BigInt(ticks) * 10_000_000n;
  return createHash('sha256')
    .update(`${windowsFileTime}${EDGE_TRUSTED_CLIENT_TOKEN}`, 'ascii')
    .digest('hex')
    .toUpperCase();
}

function generateEdgeMuid() {
  return randomBytes(16).toString('hex').toUpperCase();
}

function edgeMessage(headers, body = '') {
  return `${Object.entries(headers).map(([key, value]) => `${key}:${value}`).join('\r\n')}\r\n\r\n${body}`;
}

function parseEdgeAudioChunk(chunk) {
  if (!Buffer.isBuffer(chunk) || chunk.length < 2) return null;
  const headerLength = chunk.readUInt16BE(0);
  const headerEnd = 2 + headerLength;
  if (chunk.length <= headerEnd) return null;
  const headers = chunk.subarray(2, headerEnd).toString('utf8');
  if (!headers.includes('Path:audio')) return null;
  return chunk.subarray(headerEnd);
}

async function synthesizeWithEdgeOnline(text, language) {
  const voice = edgeVoice(language);
  const requestId = randomUUID().replaceAll('-', '');
  const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${EDGE_TRUSTED_CLIENT_TOKEN}&ConnectionId=${requestId}&Sec-MS-GEC=${generateEdgeSecMsGec()}&Sec-MS-GEC-Version=${EDGE_SEC_MS_GEC_VERSION}`;
  const ssml = `<speak version="1.0" xml:lang="${voice.lang}"><voice name="${voice.name}">${xmlEscape(text)}</voice></speak>`;

  return new Promise((resolve, reject) => {
    const audioChunks = [];
    const socket = new WebSocket(url, {
      headers: {
        'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${EDGE_CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${EDGE_CHROMIUM_MAJOR_VERSION}.0.0.0`,
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9',
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'Sec-WebSocket-Version': '13',
        Cookie: `muid=${generateEdgeMuid()};`
      },
      perMessageDeflate: true
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error('Edge online TTS timed out.'));
    }, 15000);

    socket.on('open', () => {
      socket.send(edgeMessage({
        'X-Timestamp': new Date().toISOString(),
        'Content-Type': 'application/json; charset=utf-8',
        Path: 'speech.config'
      }, JSON.stringify({
        context: {
          synthesis: {
            audio: {
              metadataoptions: {
                sentenceBoundaryEnabled: false,
                wordBoundaryEnabled: false
              },
              outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
            }
          }
        }
      })));
      socket.send(edgeMessage({
        'X-RequestId': requestId,
        'X-Timestamp': new Date().toISOString(),
        'Content-Type': 'application/ssml+xml',
        Path: 'ssml'
      }, ssml));
    });

    socket.on('message', (data, isBinary) => {
      if (isBinary) {
        const audio = parseEdgeAudioChunk(Buffer.from(data));
        if (audio?.length) audioChunks.push(audio);
        return;
      }
      const message = data.toString();
      if (message.includes('Path:turn.end')) {
        clearTimeout(timeout);
        socket.close();
        const buffer = Buffer.concat(audioChunks);
        if (buffer.length) resolve({ buffer, contentType: 'audio/mpeg', voice: `Edge ${voice.name}` });
        else reject(new Error('Edge online TTS returned no audio.'));
      }
    });

    socket.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    socket.on('close', () => {
      clearTimeout(timeout);
    });
  });
}

async function synthesizeWithBhashini(text, language) {
  if (!config.bhashiniApiKey) return null;

  const sourceLanguage = bhashiniLanguage(language);
  const serviceId = bhashiniTtsServiceId(language);
  const payload = {
    pipelineTasks: [
      {
        taskType: 'tts',
        config: {
          language: { sourceLanguage },
          serviceId,
          gender: 'female',
          samplingRate: 8000
        }
      }
    ],
    inputData: {
      input: [{ source: text }]
    }
  };

  const headers = {
    Authorization: config.bhashiniApiKey,
    'Content-Type': 'application/json'
  };
  if (config.bhashiniUserId) headers.userID = config.bhashiniUserId;

  const { data } = await axios.post(config.bhashiniBaseUrl, payload, { headers, timeout: 45000 });
  for (const response of data?.pipelineResponse || []) {
    for (const audio of response?.audio || []) {
      const content = audio?.audioContent;
      if (typeof content === 'string' && content.trim()) {
        return {
          buffer: Buffer.from(content, 'base64'),
          contentType: audio.audioUri?.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav',
          voice: `Bhashini ${sourceLanguage}`
        };
      }
    }
  }
  return null;
}

function runPowerShell(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      {
        env: { ...process.env, ...env },
        windowsHide: true
      }
    );
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `PowerShell TTS exited with code ${code}`));
    });
  });
}

async function synthesizeWithWindows(text, language) {
  if (process.platform !== 'win32') return null;
  const voiceLanguage = normalizeVoiceLanguage(language);
  const baseLanguage = voiceLanguage.split('-')[0];
  if (!['en'].includes(baseLanguage)) return null;
  const outputPath = path.join(os.tmpdir(), `spandana-tts-${randomUUID()}.wav`);
  const script = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$target = $env:SPANDANA_TTS_LANG
$base = $target.Split('-')[0]
$voice = $synth.GetInstalledVoices() |
  ForEach-Object { $_.VoiceInfo } |
  Where-Object { $_.Culture.Name -ieq $target -or $_.Culture.TwoLetterISOLanguageName -ieq $base } |
  Select-Object -First 1
if ($voice) { $synth.SelectVoice($voice.Name) }
$synth.Rate = 0
$synth.Volume = 100
$synth.SetOutputToWaveFile($env:SPANDANA_TTS_OUT)
$synth.Speak($env:SPANDANA_TTS_TEXT)
$synth.Dispose()
`;
  try {
    await runPowerShell(script, {
      SPANDANA_TTS_TEXT: text,
      SPANDANA_TTS_LANG: voiceLanguage,
      SPANDANA_TTS_OUT: outputPath
    });
    const buffer = await fs.readFile(outputPath);
    if (buffer.length < 1024) return null;
    return { buffer, contentType: 'audio/wav', voice: `Windows ${voiceLanguage}` };
  } finally {
    await fs.unlink(outputPath).catch(() => {});
  }
}

async function synthesizeWithWindowsRuntime(text, language) {
  if (process.platform !== 'win32') return null;
  const voiceLanguage = normalizeVoiceLanguage(language);
  const baseLanguage = voiceLanguage.split('-')[0];
  const outputPath = path.join(os.tmpdir(), `spandana-tts-${randomUUID()}.wav`);
  const script = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime] | Out-Null
$target = $env:SPANDANA_TTS_LANG
$base = $target.Split('-')[0]
$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
  Where-Object { $_.Language -ieq $target -or $_.Language.Split('-')[0] -ieq $base } |
  Select-Object -First 1
if (-not $voice -and $base -ne 'en') { exit 2 }
if ($voice) { $synth.Voice = $voice }
$operation = $synth.SynthesizeTextToStreamAsync($env:SPANDANA_TTS_TEXT)
$task = [System.WindowsRuntimeSystemExtensions]::AsTask($operation)
$task.Wait()
$stream = $task.Result
$file = [System.IO.File]::Create($env:SPANDANA_TTS_OUT)
[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream).CopyTo($file)
$file.Dispose()
$stream.Dispose()
$synth.Dispose()
`;
  try {
    await runPowerShell(script, {
      SPANDANA_TTS_TEXT: text,
      SPANDANA_TTS_LANG: voiceLanguage,
      SPANDANA_TTS_OUT: outputPath
    });
    const buffer = await fs.readFile(outputPath);
    if (buffer.length < 1024) return null;
    return { buffer, contentType: 'audio/wav', voice: `Windows Runtime ${voiceLanguage}` };
  } finally {
    await fs.unlink(outputPath).catch(() => {});
  }
}

export async function synthesizeSpeech(text, language) {
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    const error = new Error('Text is required for speech playback.');
    error.status = 400;
    throw error;
  }

  const bhashiniAudio = await synthesizeWithBhashini(cleanText, language).catch(() => null);
  if (bhashiniAudio) return bhashiniAudio;

  const edgeOnlineAudio = await synthesizeWithEdgeOnline(cleanText, language).catch(() => null);
  if (edgeOnlineAudio) return edgeOnlineAudio;

  const windowsRuntimeAudio = await synthesizeWithWindowsRuntime(cleanText, language).catch(() => null);
  if (windowsRuntimeAudio) return windowsRuntimeAudio;

  const windowsAudio = await synthesizeWithWindows(cleanText, language).catch(() => null);
  if (windowsAudio) return windowsAudio;

  const error = new Error('Text-to-speech audio is not available on this computer.');
  error.status = 503;
  throw error;
}

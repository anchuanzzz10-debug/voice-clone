import 'dotenv/config';
import express from 'express';
import { handleMcp } from './_mcp.js';
import { readAudioToken } from './_audioToken.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const DEFAULT_VIDEO_PATH = path.join(process.cwd(), 'private', 'reference.mp4');
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

const ALLOWED_VOICES = new Set([
  'Puck', 'Charon', 'Fenrir', 'Zephyr', 'Kore', 'Achernar',
  'Achird', 'Algenib', 'Algieba', 'Alnilam', 'Aoede', 'Autonoe',
  'Callirrhoe', 'Despina', 'Enceladus', 'Erinome', 'Gacrux', 'Iapetus',
  'Laomedeia', 'Leda', 'Orus', 'Pulcherrima', 'Rasalgethi', 'Sadachbia',
  'Sadaltager', 'Schedar', 'Sulafat', 'Umbriel', 'Vindemiatrix', 'Zubenelgenubi',
]);
// These skip the default male-creator style, which would fight the voice.
const FEMALE_VOICES = new Set([
  'Achernar', 'Aoede', 'Autonoe', 'Callirrhoe', 'Despina', 'Erinome', 'Gacrux',
  'Kore', 'Laomedeia', 'Leda', 'Pulcherrima', 'Sulafat', 'Vindemiatrix', 'Zephyr',
]);
const CLONED_VOICE_ID = /^voice_[A-Za-z0-9_-]{1,200}$/;
const ALLOWED_MODELS = new Set(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// TTS and transcription models require v1beta on @google/genai.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY || '';
  return key !== '' && key !== 'MY_GEMINI_API_KEY';
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; code?: number; message?: string };
  const rawMessage = errObj?.message || 'Unexpected error communicating with Gemini API.';
  const status = Number(errObj?.status || errObj?.code) || 500;

  if (/API_KEY_INVALID|API key not valid/i.test(rawMessage) || status === 401) {
    return {
      status: 401,
      message: 'API key is invalid or missing. Check your key in your server environment variables.',
    };
  }
  if (/PERMISSION_DENIED/i.test(rawMessage) || status === 403) {
    return {
      status: 403,
      message: 'Permission denied for this model. Verify your API key in your server environment variables.',
    };
  }
  if (/RESOURCE_EXHAUSTED|quota/i.test(rawMessage) || status === 429) {
    return {
      status: 429,
      message: 'Rate limit or quota exceeded. Please wait a moment and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage.slice(0, 320),
  };
}

function getWavDurationSeconds(buffer: Buffer): number | null {
  try {
    if (buffer.length < 44) return null;
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
      return null;
    }
    let offset = 12;
    let byteRate = 0;
    let dataSize = 0;
    while (offset + 8 <= buffer.length) {
      const chunkId = buffer.toString('ascii', offset, offset + 4);
      const chunkSize = buffer.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ' && offset + 20 <= buffer.length) {
        byteRate = buffer.readUInt32LE(offset + 16);
      } else if (chunkId === 'data') {
        dataSize = chunkSize;
        break;
      }
      offset += 8 + chunkSize;
    }
    if (byteRate > 0 && dataSize > 0) {
      return Number((dataSize / byteRate).toFixed(2));
    }
    // Fallback for standard 24kHz mono 16-bit PCM WAV
    return Number(((buffer.length - 44) / 48000).toFixed(2));
  } catch {
    return null;
  }
}

function extractAudioFromInteraction(interaction: unknown): { data: string; mimeType: string } | null {
  const obj = interaction as {
    output_audio?: { data?: string; mime_type?: string };
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };
  if (obj?.output_audio?.data) {
    return {
      data: obj.output_audio.data,
      mimeType: obj.output_audio.mime_type || 'audio/wav',
    };
  }
  if (Array.isArray(obj?.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const audioBlock = step.content.find((c) => c?.type === 'audio' && c?.data);
        if (audioBlock?.data) {
          return {
            data: audioBlock.data,
            mimeType: audioBlock.mime_type || 'audio/wav',
          };
        }
      }
    }
  }
  return null;
}

const app = express();
app.disable('x-powered-by');
// Voice samples are parsed later, after the sign-in check. Everything else stays small.
const parseSmallJson = express.json({ limit: '100kb' });
app.use((req, res, next) => (['/api/voices', '/api/clone-speech'].includes(req.path) ? next() : parseSmallJson(req, res, next)));

// ---------------------------------------------------------------------------
// Password gate. Every /api route below requireAuth needs a signed cookie.
// ---------------------------------------------------------------------------
const COOKIE_NAME = 'swara_session';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MIN_PASSWORD_LENGTH = 12;

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

function signSession(expires: number, password: string): string {
  return crypto.createHmac('sha256', password).update(`swara:${expires}`).digest('hex');
}

function isSignedIn(req: express.Request): boolean {
  const password = process.env.APP_PASSWORD || '';
  if (password.length < MIN_PASSWORD_LENGTH) return false;
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  const [expiresText = '', signature = ''] = (cookie?.slice(COOKIE_NAME.length + 1) || '').split('.');
  const expires = Number(expiresText);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  return crypto.timingSafeEqual(sha256(signature), sha256(signSession(expires, password)));
}

function setSessionCookie(res: express.Response, value: string, maxAge: number): void {
  const secure = IS_PRODUCTION ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}

// In-memory counters. On Vercel each running instance has its own, so these
// slow abuse down but are not a hard cap. Set the hard cap in Google AI Studio.
const counters = new Map<string, { count: number; resetAt: number }>();
function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = counters.get(key);
  if (!entry || entry.resetAt < now) {
    counters.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}

app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/session', (req, res) => {
  res.json({
    signedIn: isSignedIn(req),
    configured: (process.env.APP_PASSWORD || '').length >= MIN_PASSWORD_LENGTH,
  });
});

app.post('/api/login', (req, res) => {
  const password = process.env.APP_PASSWORD || '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    res.status(503).json({ error: `Set APP_PASSWORD (at least ${MIN_PASSWORD_LENGTH} characters) on the server first.` });
    return;
  }
  if (overLimit('login', 20, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    return;
  }
  const attempt = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!crypto.timingSafeEqual(sha256(attempt), sha256(password))) {
    res.status(401).json({ error: 'Wrong password.' });
    return;
  }
  counters.delete('login');
  const expires = Date.now() + SESSION_SECONDS * 1000;
  setSessionCookie(res, `${expires}.${signSession(expires, password)}`, SESSION_SECONDS);
  res.json({ ok: true });
});

app.post('/api/logout', (_req, res) => {
  setSessionCookie(res, '', 0);
  res.json({ ok: true });
});

// Has its own key (MCP_KEY), so it sits before the sign-in check.
app.all('/api/mcp', (req, res, next) => {
  handleMcp(req, res).catch(next);
});

// Download links made by the connector's generate_voice tool. The signed link is the
// permission (see _audioToken.ts), so this sits before the sign-in check too.
app.get('/api/mcp-audio', async (req, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  const key = process.env.MCP_KEY || '';
  const request = key.length >= 24 && typeof req.query.t === 'string' ? readAudioToken(req.query.t, key) : null;
  if (!request) {
    res.status(403).json({ error: 'This link is wrong or has run out. Make a new one with generate_voice.' });
    return;
  }
  if (!hasGeminiKey()) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }
  if (overLimit('mcp-audio', 30, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many voice files at once. Wait a few minutes and try again.' });
    return;
  }
  const max = Number(process.env.DAILY_LIMIT) || 100;
  if (overLimit('daily', max, 24 * 60 * 60 * 1000)) {
    res.status(429).json({ error: `Daily limit of ${max} requests reached.` });
    return;
  }
  try {
    const take = await makeSpeech({
      text: request.script,
      voice: request.voice,
      styleDirection: request.style,
      paceLabel: request.pace,
      energyLabel: request.energy,
    });
    res.setHeader('Content-Disposition', `attachment; filename="swara-${take.voice}-${Date.now()}.wav"`);
    sendSpeech(res, take);
  } catch (error) {
    sendSpeechError(res, error, 'MCP audio');
  }
});

app.use('/api', (req, res, next) => {
  if (!isSignedIn(req)) {
    res.status(401).json({ error: 'Please sign in again.' });
    return;
  }
  next();
});

app.get('/api/reference-video', (_req, res) => {
  res.sendFile(DEFAULT_VIDEO_PATH, { cacheControl: false });
});

app.use('/api', (req, res, next) => {
  const max = Number(process.env.DAILY_LIMIT) || 100;
  if (req.method === 'POST' && overLimit('daily', max, 24 * 60 * 60 * 1000)) {
    res.status(429).json({ error: `Daily limit of ${max} requests reached.` });
    return;
  }
  next();
});

app.get('/api/voices', async (_req, res) => {
  if (!hasGeminiKey()) {
    res.json({ voices: [] });
    return;
  }
  try {
    const list = await audioAi.voices.list({ type: ['replicated'] } as never);
    const voices = (list.voices ?? []) as Array<{ id?: string; display_name?: string; type?: string }>;
    res.json({
      voices: voices
        .filter((v) => v.type === 'replicated' && CLONED_VOICE_ID.test(v.id || ''))
        .map((v) => ({ id: v.id, name: v.display_name || 'Cloned voice' })),
    });
  } catch (error) {
    console.error('List voices error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

function isWavBase64(value: unknown): value is string {
  return typeof value === 'string' && value.length > 1000 && Buffer.from(value.slice(0, 16), 'base64').toString('latin1', 0, 4) === 'RIFF';
}

// Google checks that both clips are the same speaker, so consent is always required.
app.post('/api/voices', express.json({ limit: '4.4mb' }), async (req, res) => {
  if (!hasGeminiKey()) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
  const { sourceAudio, consentAudio } = req.body ?? {};
  if (!name) {
    res.status(400).json({ error: 'Give the voice a name.' });
    return;
  }
  if (!isWavBase64(sourceAudio) || !isWavBase64(consentAudio)) {
    res.status(400).json({ error: 'Add both the voice sample and the consent recording.' });
    return;
  }
  try {
    const voice = await audioAi.voices.create({
      store: true,
      voice: {
        model: 'gemini-3.8-flash-tts',
        type: 'replicated',
        display_name: name,
        replicated: {
          source_audio: { mime_type: 'audio/wav', data: sourceAudio },
          consent_audio: { mime_type: 'audio/wav', data: consentAudio },
        },
      },
    } as never);
    if (!voice.id) {
      res.status(502).json({ error: 'Google did not return a voice. Try again.' });
      return;
    }
    res.json({ id: voice.id, name });
  } catch (error) {
    console.error('Create voice error:', error);
    const formatted = formatGeminiError(error);
    const message =
      formatted.status === 403
        ? 'Google refused this. Google cloning needs a paid Gemini project; use Free cloning instead.'
        : formatted.message;
    res.status(formatted.status).json({ error: message });
  }
});

app.delete('/api/voices/:id', async (req, res) => {
  if (!CLONED_VOICE_ID.test(req.params.id)) {
    res.status(400).json({ error: 'Unknown voice.' });
    return;
  }
  try {
    await audioAi.voices.delete(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete voice error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// Free cloning: AI4Bharat's public IndicF5 demo on Hugging Face.
// It needs a free Hugging Face token (HF_TOKEN) and has a daily quota.
// ---------------------------------------------------------------------------
const INDICF5_URL = (process.env.INDICF5_URL || 'https://ai4bharat-indicf5.hf.space').replace(/\/$/, '');

class DemoError extends Error {}

async function runIndicF5(text: string, refAudio: Buffer, refText: string, token: string): Promise<Buffer> {
  const headers = { 'X-HF-Authorization': `Bearer ${token}` };
  const signal = AbortSignal.timeout(240_000);
  const call = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${INDICF5_URL}${path}`, { ...init, signal, headers: { ...headers, ...init.headers } });
    if (response.status === 401 || response.status === 403) throw new DemoError('Hugging Face refused the token. Check HF_TOKEN.');
    if (!response.ok) throw new DemoError('The free cloning demo is offline or busy. Try again later.');
    return response;
  };

  const config = (await (await call('/config')).json()) as { dependencies?: Array<{ id: number; api_name?: string }> };
  const fnIndex = config.dependencies?.find((d) => d.api_name === 'synthesize_speech')?.id;
  if (fnIndex === undefined) throw new DemoError('The free cloning demo has changed and no longer works with this app.');

  const form = new FormData();
  form.append('files', new Blob([new Uint8Array(refAudio)], { type: 'audio/wav' }), 'reference.wav');
  const [path] = (await (await call('/gradio_api/upload', { method: 'POST', body: form })).json()) as string[];

  const session = crypto.randomUUID();
  await call('/gradio_api/queue/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [text, { path, orig_name: 'reference.wav', meta: { _type: 'gradio.FileData' } }, refText],
      fn_index: fnIndex,
      session_hash: session,
    }),
  });

  const stream = await call(`/gradio_api/queue/data?session_hash=${session}`);
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of stream.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const event = JSON.parse(line.slice(5)) as {
        msg?: string;
        success?: boolean;
        output?: { error?: string | null; data?: Array<{ path?: string } | null> };
      };
      if (event.msg !== 'process_completed') continue;
      const file = event.output?.data?.[0]?.path;
      if (!event.success || !file) {
        const reason = event.output?.error || '';
        throw new DemoError(
          /quota|limit/i.test(reason)
            ? "Today's free Hugging Face quota is used up. Try again tomorrow."
            : 'The free cloning demo could not make this audio. Try a shorter script or a clearer voice clip.'
        );
      }
      // Always read from the demo itself, never from a URL in the reply.
      const audio = await call(`/gradio_api/file=${file.split('/').map(encodeURIComponent).join('/')}`);
      return Buffer.from(await audio.arrayBuffer());
    }
  }
  throw new DemoError('The free cloning demo stopped before finishing. Try again.');
}

app.post('/api/clone-speech', express.json({ limit: '1.5mb' }), async (req, res) => {
  const token = process.env.HF_TOKEN || '';
  if (!token) {
    res.status(503).json({ error: 'Free cloning needs HF_TOKEN. Add it in Vercel, then redeploy.' });
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const refText = typeof req.body?.refText === 'string' ? req.body.refText.trim() : '';
  const refAudio = req.body?.refAudio;
  if (!text || text.length > 400 || !refText || refText.length > 600 || !isWavBase64(refAudio)) {
    res.status(400).json({ error: 'The script, voice clip or clip text is missing or too long.' });
    return;
  }
  try {
    const audio = await runIndicF5(text, Buffer.from(refAudio, 'base64'), refText, token);
    res.setHeader('Content-Type', 'audio/wav');
    for (let offset = 0; offset < audio.length; offset += 256 * 1024) {
      res.write(audio.subarray(offset, offset + 256 * 1024));
    }
    res.end();
  } catch (error) {
    console.error('IndicF5 error:', error instanceof Error ? error.message : 'unknown');
    res.status(502).json({
      error: error instanceof DemoError ? error.message : 'Could not reach the free cloning demo. Try again later.',
    });
  }
});

interface SpeechOptions {
  text: string;
  voice: string;
  model?: string;
  styleDirection?: string;
  paceLabel?: string;
  energyLabel?: string;
  language?: string;
}

interface SpeechResult {
  wav: Buffer;
  mimeType: string;
  voice: string;
  model: string;
  durationSec: number | null;
}

class SpeechError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Shared by the app (/api/synthesize) and the connector's download links (/api/mcp-audio).
async function makeSpeech(options: SpeechOptions): Promise<SpeechResult> {
  const rawText = options.text.trim();
  const requestedVoice = options.voice || 'Puck';
  const requestedModel = options.model || 'gemini-3.8-flash-tts';
  const styleDirection = (options.styleDirection || '').trim();
  const paceLabel = options.paceLabel || 'Conversational';
  const energyLabel = options.energyLabel || 'Engaged';
  const language = (options.language || 'ml-IN').trim();

  if (!rawText) throw new SpeechError(400, 'Enter a script before generating audio.');
  if (rawText.length > 4000) throw new SpeechError(400, 'Script must be 4,000 characters or fewer per take.');

  const isCloned = CLONED_VOICE_ID.test(requestedVoice);
  const voice = isCloned || ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Puck';
  // Cloned voices are created for the main model, so always use it for them.
  const model = !isCloned && ALLOWED_MODELS.has(requestedModel) ? requestedModel : 'gemini-3.8-flash-tts';

  const paceNote =
    paceLabel === 'Measured'
      ? 'measured, deliberate pacing with clear micro-pauses'
      : paceLabel === 'Upbeat'
        ? 'upbeat, brisk social-reel pacing with tight transitions'
        : 'natural conversational creator pacing';

  const energyNote =
    energyLabel === 'Calm'
      ? 'calm, grounded vocal energy'
      : energyLabel === 'High'
        ? 'high-energy, enthusiastic emphasis on key takeaways'
        : 'engaged, warm, confident vocal energy';

  const combinedStyle = [
    styleDirection ||
      (isCloned && "Natural delivery in the speaker's own manner.") ||
      (FEMALE_VOICES.has(voice) &&
        'Natural Kerala Malayalam seamlessly mixed with crisp Indian-English terms. Warm, articulate, engaging short-form explainer delivery.') ||
      'Young South Indian male creator speaking natural Kerala Malayalam seamlessly mixed with crisp Indian-English marketing and everyday terms. Warm, articulate medium-low baritone, engaging short-form explainer delivery.',
    `Delivery pacing: ${paceNote}.`,
    `Energy: ${energyNote}.`,
    'Pronounce Malayalam script natively and switch cleanly to crisp English terms where written in Latin script.',
  ].join(' ');

  const interaction = await audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text: rawText,
        annotations: [
          {
            type: 'speech_metadata',
            style: combinedStyle,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        isCloned ? { voice } : { language: language || 'ml-IN', voice },
      ],
    },
    store: false,
  } as never);

  const audio = extractAudioFromInteraction(interaction);
  if (!audio?.data) {
    throw new SpeechError(502, 'No audio was returned by the speech model. Try shortening the script or adjusting the voice.');
  }
  const wav = Buffer.from(audio.data, 'base64');
  return { wav, mimeType: audio.mimeType || 'audio/wav', voice, model, durationSec: getWavDurationSeconds(wav) };
}

function sendSpeech(res: express.Response, take: SpeechResult): void {
  // Streamed as binary: a long take is bigger than Vercel's 4.5 MB buffered limit.
  res.setHeader('Content-Type', take.mimeType);
  res.setHeader('X-Take-Voice', take.voice);
  res.setHeader('X-Take-Model', take.model);
  res.setHeader('X-Take-Duration', String(take.durationSec ?? ''));
  for (let offset = 0; offset < take.wav.length; offset += 256 * 1024) {
    res.write(take.wav.subarray(offset, offset + 256 * 1024));
  }
  res.end();
}

function sendSpeechError(res: express.Response, error: unknown, label: string): void {
  if (error instanceof SpeechError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error(`${label} error:`, error);
  const formatted = formatGeminiError(error);
  res.status(formatted.status).json({ error: formatted.message });
}

app.post('/api/synthesize', async (req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const body = req.body ?? {};
    const text = (key: string) => (typeof body[key] === 'string' ? (body[key] as string) : undefined);
    const take = await makeSpeech({
      text: text('text') ?? '',
      voice: text('voice') ?? 'Puck',
      model: text('model'),
      styleDirection: text('styleDirection'),
      paceLabel: text('paceLabel'),
      energyLabel: text('energyLabel'),
      language: text('language'),
    });
    sendSpeech(res, take);
  } catch (error) {
    sendSpeechError(res, error, 'Synthesize');
  }
});

app.post('/api/analyze-reference', async (_req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    if (!fs.existsSync(DEFAULT_VIDEO_PATH)) {
      res.status(404).json({ error: 'Default reference video was not found on disk.' });
      return;
    }

    const videoBytes = fs.readFileSync(DEFAULT_VIDEO_PATH);
    const mediaBase64 = videoBytes.toString('base64');
    const mimeType = 'video/mp4';
    const fileName = 'reference.mp4';
    const mediaBlockType = 'video';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: mediaBlockType,
          mime_type: mimeType,
          data: mediaBase64,
        },
        {
          type: 'text',
          text:
            'Listen carefully to the speaker voice in this clip. Produce a precise Voice Design profile so a TTS model can closely recreate this exact speaking style, cadence, accent, and energy. Include an accurate transcript segmented with timestamps (mm:ss). Keep Malayalam speech in Malayalam script and keep English words/terms in Latin script exactly as spoken.',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            voiceTitle: { type: 'string' },
            summary: { type: 'string' },
            languageMix: { type: 'string' },
            languageCode: { type: 'string' },
            timbre: { type: 'string' },
            pacing: { type: 'string' },
            tone: { type: 'string' },
            accent: { type: 'string' },
            recommendedVoice: {
              type: 'string',
              enum: [...ALLOWED_VOICES],
            },
            styleDirection: { type: 'string' },
            deliveryNotes: {
              type: 'array',
              items: { type: 'string' },
            },
            transcript: { type: 'string' },
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  startSec: { type: 'number' },
                  timeLabel: { type: 'string' },
                  label: { type: 'string' },
                  text: { type: 'string' },
                },
                required: ['startSec', 'timeLabel', 'label', 'text'],
              },
            },
          },
          required: [
            'voiceTitle',
            'summary',
            'languageMix',
            'languageCode',
            'timbre',
            'pacing',
            'tone',
            'accent',
            'recommendedVoice',
            'styleDirection',
            'deliveryNotes',
            'transcript',
            'segments',
          ],
        },
      },
      store: false,
    } as never);

    const jsonText = (interaction as { output_text?: string }).output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Gemini did not return a voice analysis profile.' });
      return;
    }

    const profile = JSON.parse(jsonText);
    res.json({
      fileName,
      profile,
    });
  } catch (error) {
    console.error('Analyze reference error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/adapt-script', async (req, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = req.body ?? {};
    const idea = typeof body.idea === 'string' ? body.idea.trim() : '';
    const styleDirection = typeof body.styleDirection === 'string' ? body.styleDirection.trim() : '';

    if (!idea) {
      res.status(400).json({ error: 'Describe the idea or paste English text to adapt.' });
      return;
    }
    if (idea.length > 1500) {
      res.status(400).json({ error: 'Idea prompt must be 1,500 characters or fewer.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You write short-form spoken video scripts for a Malayalam creator who explains concepts using crisp Malayalam script naturally mixed with common English keywords (Manglish). Output only the spoken script text with natural punctuation and at most 2 subtle <breath> cues where pauses fit naturally. No stage directions, no headings, no quotation marks, no markdown.',
      input: [
        `Voice persona: ${styleDirection || 'Energetic Kerala Malayalam creator explaining ideas simply with crisp English keywords.'}`,
        `Adapt the following idea into a natural 15-30 second spoken script in Malayalam script with English key terms:\n${idea}`,
      ].join('\n\n'),
      store: false,
    });

    const script = interaction.output_text?.trim();
    if (!script) {
      res.status(502).json({ error: 'Could not generate a script from that prompt.' });
      return;
    }

    res.json({ script });
  } catch (error) {
    console.error('Adapt script error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const status = Number((err as { status?: number })?.status) || 500;
  res.status(status).json({ error: status === 413 ? 'That text is too long.' : 'Request failed.' });
});

export default app;

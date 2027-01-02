// Signed, short-lived download links for voices made through the Claude connector.
// The link holds the request itself (deflated and signed with a key derived from MCP_KEY),
// so nothing is stored: opening the link makes the audio and streams it back.
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export interface AudioRequest {
  script: string;
  voice: string;
  pace?: string;
  energy?: string;
  style?: string;
}

export const AUDIO_LINK_MINUTES = 60;

function signingKey(mcpKey: string): Buffer {
  return crypto.createHash('sha256').update(`swara-audio-link:${mcpKey}`).digest();
}

function sign(payload: string, mcpKey: string): string {
  return crypto.createHmac('sha256', signingKey(mcpKey)).update(payload).digest('base64url');
}

export function createAudioToken(request: AudioRequest, mcpKey: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + AUDIO_LINK_MINUTES * 60;
  const json = JSON.stringify([expires, request.script, request.voice, request.pace ?? '', request.energy ?? '', request.style ?? '']);
  const payload = zlib.deflateRawSync(Buffer.from(json, 'utf8')).toString('base64url');
  return `${payload}.${sign(payload, mcpKey)}`;
}

/** Returns the request, or null if the link was changed, cut off or has run out. */
export function readAudioToken(token: string, mcpKey: string, now = Date.now()): AudioRequest | null {
  if (typeof token !== 'string' || token.length > 12_000) return null;
  const [payload = '', signature = '', extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, mcpKey));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const json = zlib.inflateRawSync(Buffer.from(payload, 'base64url'), { maxOutputLength: 64 * 1024 }).toString('utf8');
    const parts = JSON.parse(json) as unknown[];
    if (!Array.isArray(parts) || typeof parts[0] !== 'number' || parts[0] * 1000 < now) return null;
    const [, script, voice, pace, energy, style] = parts.map((p) => (typeof p === 'string' ? p : ''));
    if (!script || !voice) return null;
    return { script, voice, pace: pace || undefined, energy: energy || undefined, style: style || undefined };
  } catch {
    return null;
  }
}

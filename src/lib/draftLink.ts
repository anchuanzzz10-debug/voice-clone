// A script and its settings packed into a link, shared by the server and the browser.
// The data sits after "#", so it is never sent to the server or written to its logs.
export interface Draft {
  script: string;
  voice?: string;
  pace?: string;
  energy?: string;
}

export const MAX_LINK_SCRIPT = 1500;
const PREFIX = 'd1.';
const MALAYALAM = 0x0d00;

// Malayalam letters take one byte instead of three, which keeps links short.
function pack(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= MALAYALAM && code < MALAYALAM + 128) out.push(128 + code - MALAYALAM);
    else if (code > 0 && code < 128) out.push(code);
    else out.push(0, code >> 8, code & 255);
  }
  return new Uint8Array(out);
}

function unpack(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b === 0) {
      text += String.fromCharCode((bytes[i + 1] << 8) | bytes[i + 2]);
      i += 2;
    } else text += String.fromCharCode(b >= 128 ? MALAYALAM + b - 128 : b);
  }
  return text;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const body = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

function checksum(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (const b of bytes) hash = Math.imul(hash ^ b, 0x01000193) >>> 0;
  return hash;
}

export async function encodeDraft(draft: Draft): Promise<string> {
  const raw = pack(JSON.stringify([draft.script, draft.voice ?? '', draft.pace ?? '', draft.energy ?? '']));
  const zipped = await pipe(raw, new CompressionStream('deflate-raw'));
  const sum = checksum(raw);
  const all = [sum >>> 24, (sum >>> 16) & 255, (sum >>> 8) & 255, sum & 255, ...zipped];
  const base64 = btoa(all.map((b) => String.fromCharCode(b)).join(''));
  return PREFIX + base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null when there is no draft. Throws when the link was cut off or changed. */
export async function decodeDraft(hash: string): Promise<Draft | null> {
  const value = hash.replace(/^#/, '');
  if (!value.startsWith(PREFIX)) return null;
  if (value.length > 12_000) throw new Error('Link too long');
  const all = Uint8Array.from(atob(value.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const raw = await pipe(all.slice(4), new DecompressionStream('deflate-raw'));
  if (checksum(raw) !== new DataView(all.buffer).getUint32(0)) throw new Error('Link damaged');
  const parts = JSON.parse(unpack(raw)) as unknown[];
  const [script, voice, pace, energy] = parts.map((p) => (typeof p === 'string' ? p : ''));
  return { script: script.slice(0, 4000), voice, pace, energy };
}

import { FreeVoice } from '../types';
import { joinWavs } from './audioUtils';
import { blobToBase64, postJson } from './api';

const DB_NAME = 'swara-free-voices';
const STORE = 'voices';
const PART_LENGTH = 200;
export const FREE_CLONE_MAX_CHARS = 1000;

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const loadFreeVoices = () => withStore<FreeVoice[]>('readonly', (s) => s.getAll());
export const saveFreeVoice = (voice: FreeVoice) => withStore('readwrite', (s) => s.put(voice));
export const deleteFreeVoice = (id: string) => withStore('readwrite', (s) => s.delete(id));

/** Splits a script at sentence ends, then at spaces, into parts the demo can handle. */
export function splitScript(script: string, max = PART_LENGTH): string[] {
  const clean = script.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const pieces = (clean.match(/[^.!?\u0964]+[.!?\u0964]*/g) ?? []).flatMap((sentence) => {
    const out: string[] = [];
    let rest = sentence.trim();
    while (rest.length > max) {
      const space = rest.lastIndexOf(' ', max);
      const cut = space > 0 ? space : max;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut).trim();
    }
    return rest ? [...out, rest] : out;
  });
  const parts: string[] = [];
  for (const piece of pieces) {
    const last = parts[parts.length - 1];
    if (last && last.length + piece.length < max) parts[parts.length - 1] = `${last} ${piece}`;
    else parts.push(piece);
  }
  return parts;
}

export async function speakWithFreeVoice(
  voice: FreeVoice,
  script: string,
  onProgress: (part: number, total: number) => void
): Promise<{ wav: Blob; seconds: number }> {
  if (script.length > FREE_CLONE_MAX_CHARS) {
    throw new Error(`Free cloning takes up to ${FREE_CLONE_MAX_CHARS} characters at a time. Split this script into shorter takes.`);
  }
  const parts = splitScript(script);
  const refAudio = await blobToBase64(voice.refAudio);
  const clips: Blob[] = [];
  for (const [index, text] of parts.entries()) {
    onProgress(index + 1, parts.length);
    const response = await postJson('/api/clone-speech', { text, refAudio, refText: voice.refText }, 'Free cloning failed.');
    clips.push(await response.blob());
  }
  return joinWavs(clips);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimePrecise(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function downloadAudioBase64(base64: string, filename: string, mimeType = 'audio/wav'): void {
  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function extractWaveformPeaks(base64: string, barCount = 96): Promise<number[]> {
  try {
    const blob = base64ToBlob(base64, 'audio/wav');
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return [];
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const channelData = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
      const peaks: number[] = [];
      let maxPeak = 0.01;
      for (let i = 0; i < barCount; i++) {
        const start = i * blockSize;
        const end = Math.min(channelData.length, start + blockSize);
        let sum = 0;
        let count = 0;
        for (let j = start; j < end; j++) {
          const abs = Math.abs(channelData[j]);
          sum += abs * abs;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sum / count) : 0;
        peaks.push(rms);
        if (rms > maxPeak) maxPeak = rms;
      }
      return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return [];
  }
}

export function estimateReadSeconds(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, ' ').replace(/\|[^|]+\|/g, ' ').trim();
  if (!cleaned) return 0;
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  // Malayalam + English creator explainer average ~135 WPM (about 2.25 words/sec)
  return Math.max(1, Math.round(words / 2.25));
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - timestamp) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const WAV_RATE = 24000;

async function decodeMono24k(file: Blob, maxSeconds: number): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 1, WAV_RATE);
  const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  const seconds = Math.min(decoded.duration, maxSeconds);
  const offline = new OfflineAudioContext(1, Math.max(1, Math.floor(seconds * WAV_RATE)), WAV_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

function encodeWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, WAV_RATE, true);
  view.setUint32(28, WAV_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}

/** Decodes any audio or video file the browser can play into 24 kHz mono 16-bit WAV. */
export async function toWav24k(file: Blob, maxSeconds: number): Promise<{ wav: Blob; seconds: number }> {
  const samples = await decodeMono24k(file, maxSeconds);
  return { wav: encodeWav(samples), seconds: samples.length / WAV_RATE };
}

/** Joins clips into one WAV with a short pause between them. */
export async function joinWavs(clips: Blob[]): Promise<{ wav: Blob; seconds: number }> {
  const parts = await Promise.all(clips.map((clip) => decodeMono24k(clip, 600)));
  const gap = Math.floor(WAV_RATE * 0.25);
  const joined = new Float32Array(parts.reduce((sum, p) => sum + p.length, 0) + gap * (parts.length - 1));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length + gap;
  }
  return { wav: encodeWav(joined), seconds: joined.length / WAV_RATE };
}

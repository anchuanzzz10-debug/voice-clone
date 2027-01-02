import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square, Upload, X } from 'lucide-react';
import { blobToBase64, postJson } from '../lib/api';
import { toWav24k } from '../lib/audioUtils';
import { ClonedVoice } from '../types';

const CONSENT_TEXT =
  'I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.';

export interface Clip {
  wav: Blob;
  url: string;
  seconds: number;
}

interface ClipInputProps {
  label: string;
  help: string;
  minSeconds: number;
  maxSeconds: number;
  clip: Clip | null;
  onClip: (clip: Clip | null) => void;
}

export function ClipInput({ label, help, minSeconds, maxSeconds, clip, onClip }: ClipInputProps) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const seconds = (Date.now() - started) / 1000;
      setElapsed(seconds);
      if (seconds >= maxSeconds && recorderRef.current?.state === 'recording') recorderRef.current.stop();
    }, 200);
    return () => window.clearInterval(timer);
  }, [recording, maxSeconds]);

  // Release the microphone if the panel closes mid-recording.
  useEffect(() => () => recorderRef.current?.stream.getTracks().forEach((track) => track.stop()), []);

  const useFile = async (file: Blob) => {
    setError('');
    try {
      const { wav, seconds } = await toWav24k(file, maxSeconds);
      if (seconds < minSeconds) {
        setError(`Too short (${seconds.toFixed(0)}s). It needs at least ${minSeconds} seconds.`);
        return;
      }
      onClip({ wav, url: URL.createObjectURL(wav), seconds });
    } catch {
      setError('Could not read that file. Try an MP3, M4A, WAV or MP4.');
    }
  };

  const startRecording = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        void useFile(new Blob(chunks, { type: recorder.mimeType }));
      };
      recorderRef.current = recorder;
      onClip(null);
      setElapsed(0);
      recorder.start();
      setRecording(true);
    } catch {
      setError('Could not use the microphone. Allow access in your browser, or upload a file.');
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[#F2F4F8]">{label}</p>
      <p className="text-xs leading-relaxed text-[#9AA3B5]">{help}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (recording ? recorderRef.current?.stop() : void startRecording())}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
            recording ? 'border-red-400/60 text-red-300' : 'border-white/[0.1] text-[#D4DAE6] hover:bg-white/[0.05]'
          }`}
        >
          {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          <span>{recording ? `Stop (${elapsed.toFixed(0)}s)` : 'Record'}</span>
        </button>
        <button
          type="button"
          disabled={recording}
          onClick={() => fileRef.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] disabled:opacity-50 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,video/mp4,video/quicktime"
          aria-label={`Upload ${label}`}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void useFile(file);
          }}
        />
        {clip && <span className="text-xs text-[#A3F026]">Ready, {clip.seconds.toFixed(0)}s</span>}
      </div>
      {clip && <audio controls src={clip.url} className="h-9 w-full" />}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

interface CloneVoicePanelProps {
  onCreated: (voice: ClonedVoice) => void;
  onClose: () => void;
}

export function CloneVoicePanel({ onCreated, onClose }: CloneVoicePanelProps) {
  const [name, setName] = useState('');
  const [sample, setSample] = useState<Clip | null>(null);
  const [consent, setConsent] = useState<Clip | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!sample || !consent) return;
    setBusy(true);
    setError('');
    try {
      const response = await postJson(
        '/api/voices',
        {
          name: name.trim(),
          sourceAudio: await blobToBase64(sample.wav),
          consentAudio: await blobToBase64(consent.wav),
        },
        'Could not clone the voice.'
      );
      onCreated((await response.json()) as ClonedVoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clone the voice.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 rounded-xl border border-white/[0.1] bg-[#12161F] p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#F2F4F8]">Clone a voice</h2>
        <button type="button" onClick={onClose} aria-label="Close voice cloning" className="text-[#687387] hover:text-[#F2F4F8] cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2">
        <label htmlFor="clone-name" className="block text-xs font-semibold text-[#F2F4F8]">
          Name
        </label>
        <input
          id="clone-name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="My voice"
          className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0E14] px-3 text-base text-[#F2F4F8] placeholder-[#687387] focus:border-[#A3F026] focus:outline-none"
        />
      </div>
      <ClipInput
        label="1. Voice sample"
        help="10 to 30 seconds of one person speaking naturally, with no music. Only the first 30 seconds are used."
        minSeconds={10}
        maxSeconds={30}
        clip={sample}
        onClip={setSample}
      />
      <ClipInput
        label="2. Consent recording"
        help="The same person reads the sentence below aloud, on the same microphone and in the same room if possible."
        minSeconds={3}
        maxSeconds={20}
        clip={consent}
        onClip={setConsent}
      />
      <blockquote className="rounded-lg bg-[#0B0E14] px-3 py-2.5 text-sm leading-relaxed text-[#F2F4F8]">{CONSENT_TEXT}</blockquote>
      <p className="text-xs leading-relaxed text-[#9AA3B5]">
        Google also accepts this in Malayalam.{' '}
        <a
          href="https://ai.google.dev/gemini-api/docs/voice-replication"
          target="_blank"
          rel="noreferrer"
          className="text-[#A3F026] underline"
        >
          See the Malayalam wording
        </a>
        . Both recordings go to Google, which checks they match and stores the voice in your Gemini project.
      </p>
      {error && (
        <p role="alert" className="text-xs leading-relaxed text-red-400">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={handleCreate}
        disabled={busy || !name.trim() || !sample || !consent}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#A3F026] text-sm font-semibold text-[#0B0E14] hover:bg-[#B2F542] disabled:opacity-50 cursor-pointer"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{busy ? 'Cloning voice...' : 'Create voice'}</span>
      </button>
    </div>
  );
}

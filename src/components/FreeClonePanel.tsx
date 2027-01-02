import { useState } from 'react';
import { X } from 'lucide-react';
import { saveFreeVoice } from '../lib/freeVoices';
import { FreeVoice } from '../types';
import { Clip, ClipInput } from './CloneVoicePanel';

interface FreeClonePanelProps {
  onCreated: (voice: FreeVoice) => void;
  onClose: () => void;
}

export function FreeClonePanel({ onCreated, onClose }: FreeClonePanelProps) {
  const [name, setName] = useState('');
  const [sample, setSample] = useState<Clip | null>(null);
  const [refText, setRefText] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!sample) return;
    const voice: FreeVoice = {
      id: `free_${crypto.randomUUID()}`,
      name: name.trim(),
      refAudio: sample.wav,
      refText: refText.trim(),
    };
    try {
      await saveFreeVoice(voice);
      onCreated(voice);
    } catch {
      setError('Could not save the voice in this browser. Check that private browsing is off.');
    }
  };

  return (
    <div className="space-y-5 rounded-xl border border-white/[0.1] bg-[#12161F] p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#F2F4F8]">Free cloning</h2>
        <button type="button" onClick={onClose} aria-label="Close free cloning" className="text-[#687387] hover:text-[#F2F4F8] cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2">
        <label htmlFor="free-name" className="block text-xs font-semibold text-[#F2F4F8]">
          Name
        </label>
        <input
          id="free-name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="My voice"
          className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0E14] px-3 text-base text-[#F2F4F8] placeholder-[#687387] focus:border-[#A3F026] focus:outline-none"
        />
      </div>
      <ClipInput
        label="1. Voice sample"
        help="5 to 12 seconds of one person speaking Malayalam, with no music. Stop at the end of a sentence; anything after 12 seconds is cut."
        minSeconds={5}
        maxSeconds={12}
        clip={sample}
        onClip={setSample}
      />
      <div className="space-y-2">
        <label htmlFor="free-text" className="block text-xs font-semibold text-[#F2F4F8]">
          2. Exact words in the sample
        </label>
        <textarea
          id="free-text"
          rows={3}
          value={refText}
          maxLength={600}
          onChange={(e) => setRefText(e.target.value)}
          placeholder="Type exactly what is said, in Malayalam script"
          className="w-full rounded-lg border border-white/[0.1] bg-[#0B0E14] px-3 py-2 text-base text-[#F2F4F8] placeholder-[#687387] focus:border-[#A3F026] focus:outline-none"
        />
      </div>
      <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D4DAE6] cursor-pointer">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#A3F026]" />
        <span>This is my voice, or the speaker has clearly agreed to it being cloned.</span>
      </label>
      <p className="text-xs leading-relaxed text-[#9AA3B5]">
        The sample is saved in this browser. Each time you convert, it is sent to AI4Bharat's public IndicF5 demo on Hugging Face,
        which has a daily limit and can be busy or offline.
      </p>
      {error && (
        <p role="alert" className="text-xs leading-relaxed text-red-400">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={!name.trim() || !sample || !refText.trim() || !agreed}
        className="h-10 w-full rounded-lg bg-[#A3F026] text-sm font-semibold text-[#0B0E14] hover:bg-[#B2F542] disabled:opacity-50 cursor-pointer"
      >
        Save voice
      </button>
    </div>
  );
}

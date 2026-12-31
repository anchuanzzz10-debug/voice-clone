import { ArrowUpRight, Copy, Check, Play } from 'lucide-react';
import { useState } from 'react';
import { VoiceProfile } from '../types';

interface VoiceProfileViewProps {
  profile: VoiceProfile;
  fileName: string;
  onJumpToTime: (seconds: number) => void;
  onUseSegmentInStudio: (text: string) => void;
  onApplyStyleDirection: (style: string) => void;
}

export function VoiceProfileView({
  profile,
  fileName,
  onJumpToTime,
  onUseSegmentInStudio,
  onApplyStyleDirection,
}: VoiceProfileViewProps) {
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(profile.transcript);
      setCopiedTranscript(true);
      window.setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-white/[0.08] pb-6">
        <p className="text-xs text-[#9AA3B5]">
          {fileName} · {profile.languageMix} · Recommended voice: {profile.recommendedVoice}
        </p>
        <h1 className="studio-heading mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#F2F4F8]">
          {profile.voiceTitle}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#9AA3B5] leading-relaxed">
          {profile.summary}
        </p>
      </div>

      {/* Key Delivery Notes */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#F2F4F8]">Delivery characteristics</h2>
        <div className="divide-y divide-white/[0.07] border-y border-white/[0.08]">
          {profile.deliveryNotes.map((note, idx) => (
            <div key={idx} className="flex gap-4 py-3.5 text-sm">
              <span className="font-mono text-xs text-[#687387] tabular shrink-0 pt-0.5">
                0{idx + 1}
              </span>
              <p className="text-[#D4DAE6] leading-relaxed">{note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Voice Design Direction Block */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-[#F2F4F8]">Voice design prompt</h2>
          <button
            type="button"
            onClick={() => onApplyStyleDirection(profile.styleDirection)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#A3F026] hover:text-[#B2F542] cursor-pointer transition-colors"
          >
            <span>Use in Studio</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#12161F] p-5">
          <p className="text-sm text-[#D4DAE6] leading-relaxed">{profile.styleDirection}</p>
        </div>
      </section>

      {/* Timestamped Transcript */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-[#F2F4F8]">Reference transcript</h2>
          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] cursor-pointer transition-colors"
          >
            {copiedTranscript ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#A3F026]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy full script</span>
              </>
            )}
          </button>
        </div>

        <div className="divide-y divide-white/[0.07] border-y border-white/[0.08]">
          {profile.segments.map((seg, idx) => (
            <div
              key={`${seg.timeLabel}-${idx}`}
              className="group flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5 py-4"
            >
              <button
                type="button"
                onClick={() => onJumpToTime(seg.startSec)}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A3F026] hover:text-[#B2F542] tabular whitespace-nowrap shrink-0 cursor-pointer sm:w-20 pt-0.5"
              >
                <Play className="h-3 w-3" />
                <span>{seg.timeLabel}</span>
              </button>

              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-[#9AA3B5] mb-1">{seg.label}</p>
                <p className="font-ml text-sm text-[#F2F4F8] leading-relaxed">{seg.text}</p>
              </div>

              <button
                type="button"
                onClick={() => onUseSegmentInStudio(seg.text)}
                className="self-start sm:self-center text-xs font-medium text-[#9AA3B5] hover:text-[#F2F4F8] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Load in Studio
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

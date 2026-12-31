import { useState } from 'react';
import { Loader2, Pause, Play, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { formatTime } from '../lib/audioUtils';
import { VoiceProfile } from '../types';

interface ReferencePanelProps {
  videoUrl: string;
  fileName: string;
  profile: VoiceProfile;
  isAnalyzing: boolean;
  analyzeError: string | null;
  onReanalyze: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onPlayingChange?: (playing: boolean) => void;
  onOpenProfile: () => void;
}

export function ReferencePanel({
  videoUrl,
  fileName,
  profile,
  isAnalyzing,
  analyzeError,
  onReanalyze,
  videoRef,
  onPlayingChange,
  onOpenProfile,
}: ReferencePanelProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(79);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = videoRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <aside className="flex flex-col gap-5">
      <div>
        <h2 className="text-sm font-semibold text-[#F2F4F8]">Reference voice</h2>
        <p className="mt-1 text-xs text-[#9AA3B5] truncate">
          {fileName} · {formatTime(duration)} · {profile.languageMix}
        </p>
      </div>

      {/* Reference video player frame */}
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E1118]">
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          preload="metadata"
          className="block aspect-[9/16] max-h-[420px] w-full object-contain bg-[#090B10]"
          onClick={togglePlay}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => {
            setIsPlaying(true);
            onPlayingChange?.(true);
          }}
          onPause={() => {
            setIsPlaying(false);
            onPlayingChange?.(false);
          }}
          onEnded={() => {
            setIsPlaying(false);
            onPlayingChange?.(false);
          }}
        />

        {/* Scrim + custom playback controls */}
        <div className="bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3.5 pb-3 pt-6 absolute inset-x-0 bottom-0">
          <div
            role="slider"
            aria-label="Reference video progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={handleSeek}
            className="group mb-2.5 h-2 w-full cursor-pointer flex items-center"
          >
            <div className="relative h-1 w-full rounded-full bg-white/20">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#A3F026]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause reference' : 'Play reference'}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 text-white hover:bg-white/22 cursor-pointer transition-colors"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
              </button>
              <span className="font-mono text-[11px] text-white/85 tabular">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute reference' : 'Mute reference'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/12 hover:text-white cursor-pointer transition-colors"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Re-analyze voice action */}
      <button
        type="button"
        onClick={onReanalyze}
        disabled={isAnalyzing}
        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#12161F] px-3 text-xs font-medium text-[#F2F4F8] whitespace-nowrap cursor-pointer transition-colors hover:bg-[#171C27] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isAnalyzing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A3F026]" />
            <span>Analyzing voice...</span>
          </>
        ) : (
          <>
            <RefreshCw className="h-3.5 w-3.5 text-[#9AA3B5]" />
            <span>Re-analyze voice</span>
          </>
        )}
      </button>

      {analyzeError && (
        <p className="text-xs text-red-400 leading-relaxed">{analyzeError}</p>
      )}

      {/* Clean hairline-divided vocal profile traits (zero pill boxes) */}
      <div className="border-t border-white/[0.08] pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#F2F4F8]">{profile.voiceTitle}</h3>
          <button
            type="button"
            onClick={onOpenProfile}
            className="text-xs text-[#9AA3B5] hover:text-[#A3F026] cursor-pointer transition-colors"
          >
            Full profile
          </button>
        </div>

        <dl className="divide-y divide-white/[0.06] text-xs">
          <div className="py-2.5 flex flex-col gap-0.5">
            <dt className="text-[#687387]">Timbre</dt>
            <dd className="text-[#D4DAE6] leading-relaxed">{profile.timbre}</dd>
          </div>
          <div className="py-2.5 flex flex-col gap-0.5">
            <dt className="text-[#687387]">Pacing</dt>
            <dd className="text-[#D4DAE6] leading-relaxed">{profile.pacing}</dd>
          </div>
          <div className="py-2.5 flex flex-col gap-0.5">
            <dt className="text-[#687387]">Tone</dt>
            <dd className="text-[#D4DAE6] leading-relaxed">{profile.tone}</dd>
          </div>
          <div className="py-2.5 flex flex-col gap-0.5">
            <dt className="text-[#687387]">Accent</dt>
            <dd className="text-[#D4DAE6] leading-relaxed">{profile.accent}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

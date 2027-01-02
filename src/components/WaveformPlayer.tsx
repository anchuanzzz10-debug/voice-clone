import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Volume2 } from 'lucide-react';
import { base64ToBlob, downloadAudioBase64, extractWaveformPeaks, formatTimePrecise } from '../lib/audioUtils';
import { TakeRecord } from '../types';

interface WaveformPlayerProps {
  take: TakeRecord | null;
  isGenerating: boolean;
  onCompareOriginal: () => void;
  isOriginalPlaying: boolean;
  pauseSignal: number;
}

const SPEED_OPTIONS = [0.85, 1, 1.15];

export function WaveformPlayer({
  take,
  isGenerating,
  onCompareOriginal,
  isOriginalPlaying,
  pauseSignal,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!take?.audioBase64) {
      setObjectUrl(null);
      setPeaks([]);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    const blob = base64ToBlob(take.audioBase64, take.mimeType || 'audio/wav');
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    setDuration(take.durationSec || 0);
    setCurrentTime(0);
    setIsPlaying(false);

    let cancelled = false;
    void extractWaveformPeaks(take.audioBase64, 92).then((extracted) => {
      if (!cancelled) setPeaks(extracted);
    });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [take?.id, take?.audioBase64, take?.mimeType, take?.durationSec]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, objectUrl]);

  useEffect(() => {
    if (pauseSignal > 0 && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [pauseSignal]);

  // Draw crisp Canvas waveform
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(100, Math.floor(rect.width));
    const height = Math.max(48, Math.floor(rect.height));

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const midY = height / 2;

    if (!peaks.length) {
      // Flat hairline baseline when idle or loading
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();
      return;
    }

    const barCount = peaks.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

    for (let i = 0; i < barCount; i++) {
      const peak = peaks[i];
      const barHeight = Math.max(4, peak * (height - 12));
      const x = i * (barWidth + gap);
      const y = midY - barHeight / 2;
      const barProgress = i / barCount;

      ctx.fillStyle = barProgress <= progressRatio ? '#A3F026' : 'rgba(242, 244, 248, 0.24)';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, barWidth, barHeight, 2);
      } else {
        ctx.rect(x, y, barWidth, barHeight);
      }
      ctx.fill();
    }
  }, [peaks, currentTime, duration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !objectUrl) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = audioRef.current;
    if (!el || !duration || !objectUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const handleDownload = () => {
    if (!take?.audioBase64) return;
    const safeVoice = (/^(voice|free)_/.test(take.voice) ? 'cloned' : take.voice.toLowerCase());
    downloadAudioBase64(take.audioBase64, `swara-${safeVoice}-${take.id.slice(0, 6)}.wav`, take.mimeType);
  };

  if (isGenerating) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#12161F] p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/[0.06] animate-pulse" />
            <div>
              <p className="text-sm font-medium text-[#F2F4F8]">Synthesizing voice take...</p>
              <p className="text-xs text-[#9AA3B5]">Rendering 24 kHz studio WAV from your direction</p>
            </div>
          </div>
          <span className="font-mono text-xs text-[#687387] tabular">00:00.0</span>
        </div>
        <div className="mt-4 h-14 w-full rounded-lg bg-white/[0.03] animate-pulse" />
      </div>
    );
  }

  if (!take?.audioBase64) {
    return (
      <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#12161F]/60 px-5 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#9AA3B5] shrink-0">
              <Volume2 className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#F2F4F8]">Ready to generate your first take</p>
              <p className="text-xs text-[#9AA3B5]">
                Your synthesized WAV audio and waveform preview will appear here for playback and comparison.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCompareOriginal}
            className="h-9 px-3.5 rounded-lg border border-white/[0.1] text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {isOriginalPlaying ? 'Pause Original' : 'Play Original'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#12161F] p-5">
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            e.currentTarget.playbackRate = speed;
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(duration);
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause generated voice' : 'Play generated voice'}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#A3F026] text-[#0B0E14] hover:bg-[#B2F542] cursor-pointer transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <div>
            <p className="text-sm font-semibold text-[#F2F4F8]">
              {take.voiceLabel || take.voice} · {take.paceLabel}
            </p>
            <p className="font-mono text-xs text-[#9AA3B5] tabular">
              {formatTimePrecise(currentTime)} / {formatTimePrecise(duration)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-[#0B0E14] p-0.5 border border-white/[0.08]">
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setSpeed(rate)}
                className={`px-2 py-1 rounded-md font-mono text-[11px] tabular cursor-pointer transition-colors ${
                  speed === rate
                    ? 'bg-[#1C2230] text-[#F2F4F8]'
                    : 'text-[#687387] hover:text-[#D4DAE6]'
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
              onCompareOriginal();
            }}
            className={`h-8 rounded-lg border px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              isOriginalPlaying
                ? 'border-[#A3F026]/50 bg-[#A3F026]/10 text-[#A3F026]'
                : 'border-white/[0.1] text-[#D4DAE6] hover:bg-white/[0.05]'
            }`}
          >
            {isOriginalPlaying ? 'Pause Original' : 'Compare Original'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#D4DAE6] whitespace-nowrap cursor-pointer transition-colors hover:bg-white/[0.05]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>WAV</span>
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="mt-4 h-16 w-full cursor-pointer rounded-lg bg-[#0B0E14]/70 px-2"
        aria-label="Generated audio waveform. Click to seek."
      />
    </div>
  );
}

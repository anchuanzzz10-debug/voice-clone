import { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Pause, Play, Search, Trash2, Volume2 } from 'lucide-react';
import { downloadAudioBase64, formatRelativeDate, formatTimePrecise } from '../lib/audioUtils';
import { TakeRecord } from '../types';

interface TakesViewProps {
  takes: TakeRecord[];
  activeTakeId: string | null;
  playingTakeId: string | null;
  onPlayTake: (take: TakeRecord) => void;
  onLoadTakeInStudio: (take: TakeRecord) => void;
  onDeleteTake: (id: string) => void;
  onGoToStudio: () => void;
}

export function TakesView({
  takes,
  activeTakeId,
  playingTakeId,
  onPlayTake,
  onLoadTakeInStudio,
  onDeleteTake,
  onGoToStudio,
}: TakesViewProps) {
  const [query, setQuery] = useState('');

  const filteredTakes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return takes;
    return takes.filter(
      (t) =>
        t.script.toLowerCase().includes(q) ||
        (t.voiceLabel || t.voice).toLowerCase().includes(q) ||
        t.paceLabel.toLowerCase().includes(q)
    );
  }, [takes, query]);

  if (takes.length === 0) {
    return (
      <div className="space-y-6">
        <div className="border-b border-white/[0.08] pb-6">
          <h1 className="studio-heading text-2xl sm:text-3xl font-semibold tracking-tight text-[#F2F4F8]">
            Saved takes
          </h1>
          <p className="mt-2 text-sm text-[#9AA3B5]">
            Generated WAV takes are stored locally in your browser so you can replay, compare, and download them anytime.
          </p>
        </div>

        <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#12161F]/50 px-6 py-14 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-white/[0.05] text-[#9AA3B5]">
            <Volume2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[#F2F4F8]">No takes recorded yet</h2>
          <p className="mt-1.5 text-xs text-[#9AA3B5] max-w-sm mx-auto leading-relaxed">
            Generate your first Malayalam or English voiceover take in the Studio to build your local comparison library.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 inline-flex h-9 items-center justify-center rounded-lg bg-[#A3F026] px-4 text-xs font-semibold text-[#0B0E14] hover:bg-[#B2F542] cursor-pointer transition-colors"
          >
            Open Studio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="studio-heading text-2xl sm:text-3xl font-semibold tracking-tight text-[#F2F4F8]">
            Saved takes
          </h1>
          <p className="mt-1.5 text-xs text-[#9AA3B5] tabular">
            {takes.length} {takes.length === 1 ? 'take' : 'takes'} stored locally · WAV 24 kHz mono
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#687387]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by script or voice..."
            aria-label="Filter saved takes"
            className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#12161F] pl-9 pr-3 text-xs text-[#F2F4F8] placeholder-[#687387] focus:border-[#A3F026] focus:outline-none"
          />
        </div>
      </div>

      {filteredTakes.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#9AA3B5]">No takes match &ldquo;{query}&rdquo;.</p>
      ) : (
        <div className="divide-y divide-white/[0.07] border-b border-white/[0.08]">
          {filteredTakes.map((take) => {
            const isActive = take.id === activeTakeId;
            const isPlaying = take.id === playingTakeId;
            return (
              <div
                key={take.id}
                className={`flex flex-col sm:flex-row sm:items-center gap-4 py-4 px-2 rounded-lg transition-colors ${
                  isActive ? 'bg-white/[0.025]' : 'hover:bg-white/[0.02]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTake(take)}
                  disabled={!take.audioBase64}
                  aria-label={isPlaying ? 'Pause take' : 'Play take'}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
                    isPlaying
                      ? 'bg-[#A3F026] text-[#0B0E14]'
                      : 'bg-white/[0.07] text-[#F2F4F8] hover:bg-white/[0.14]'
                  }`}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                </button>

                <div className="flex-1 min-w-0">
                  <p className="font-ml text-sm text-[#F2F4F8] truncate">{take.script}</p>
                  <p className="mt-0.5 text-xs text-[#9AA3B5] tabular">
                    {take.voiceLabel || take.voice} · {take.paceLabel} · {take.energyLabel} ·{' '}
                    {formatTimePrecise(take.durationSec)} · {formatRelativeDate(take.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadTakeInStudio(take)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-[#D4DAE6] hover:bg-white/[0.06] whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <span>Load</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>

                  {take.audioBase64 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadAudioBase64(
                          take.audioBase64!,
                          `swara-${/^(voice|free)_/.test(take.voice) ? 'cloned' : take.voice.toLowerCase()}-${take.id.slice(0, 6)}.wav`,
                          take.mimeType
                        )
                      }
                      aria-label="Download WAV"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-[#D4DAE6] hover:bg-white/[0.06] cursor-pointer transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteTake(take.id)}
                    aria-label="Delete take"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#687387] hover:bg-red-500/10 hover:text-red-400 cursor-pointer transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

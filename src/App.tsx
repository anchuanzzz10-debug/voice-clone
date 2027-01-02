import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, PenLine, RotateCcw, Trash2, X } from 'lucide-react';
import { CloneVoicePanel } from './components/CloneVoicePanel';
import { FreeClonePanel } from './components/FreeClonePanel';
import { ReferencePanel } from './components/ReferencePanel';
import { TakesView } from './components/TakesView';
import { TopBar } from './components/TopBar';
import { VoiceProfileView } from './components/VoiceProfileView';
import { WaveformPlayer } from './components/WaveformPlayer';
import {
  DEFAULT_REFERENCE_FILE_NAME,
  DEFAULT_REFERENCE_VIDEO_URL,
  FEATURED_VOICE_COUNT,
  INITIAL_VOICE_PROFILE,
  SCRIPT_PRESETS,
  VOICE_OPTIONS,
} from './data/referenceVoice';
import { base64ToBlob, estimateReadSeconds } from './lib/audioUtils';
import { blobToBase64, postJson } from './lib/api';
import { deleteFreeVoice, loadFreeVoices, speakWithFreeVoice } from './lib/freeVoices';
import { decodeDraft } from './lib/draftLink';
import { deleteTake, loadAllTakes, saveTake } from './lib/takesStore';
import {
  AppSection,
  ClonedVoice,
  FreeVoice,
  EnergyOption,
  PaceOption,
  TakeRecord,
  TtsModel,
  VoiceProfile,
} from './types';

const PACE_OPTIONS: PaceOption[] = ['Measured', 'Conversational', 'Upbeat'];
const ENERGY_OPTIONS: EnergyOption[] = ['Calm', 'Engaged', 'High'];
const CUE_SNIPPETS = ['<breath>', '<laugh>', ' — '];

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('studio');

  // Reference clip & analyzed profile state
  const [profile, setProfile] = useState<VoiceProfile>(INITIAL_VOICE_PROFILE);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isOriginalPlaying, setIsOriginalPlaying] = useState(false);

  // Malayalam TTS studio state
  const [activePresetId, setActivePresetId] = useState<string>('intro');
  const [script, setScript] = useState<string>(SCRIPT_PRESETS[0].text);
  const [voice, setVoice] = useState<string>(INITIAL_VOICE_PROFILE.recommendedVoice);
  const [model, setModel] = useState<TtsModel>('gemini-3.8-flash-tts');
  const [paceLabel, setPaceLabel] = useState<PaceOption>('Upbeat');
  const [energyLabel, setEnergyLabel] = useState<EnergyOption>('Engaged');
  const [styleDirection, setStyleDirection] = useState<string>(INITIAL_VOICE_PROFILE.styleDirection);

  // Stock voice list
  const [showAllVoices, setShowAllVoices] = useState(false);
  const [genderFilter, setGenderFilter] = useState<'All' | 'Male' | 'Female'>('All');
  const isFemaleVoice = VOICE_OPTIONS.find((v) => v.id === voice)?.gender === 'Female';
  const visibleVoices = showAllVoices
    ? VOICE_OPTIONS.filter((v) => genderFilter === 'All' || v.gender === genderFilter)
    : VOICE_OPTIONS.filter((v, i) => i < FEATURED_VOICE_COUNT || v.id === voice);

  // Cloned voices, stored in the Gemini project
  const [clonedVoices, setClonedVoices] = useState<ClonedVoice[]>([]);
  const [showClone, setShowClone] = useState(false);
  const [cloneListError, setCloneListError] = useState('');
  const clonedVoice = clonedVoices.find((v) => v.id === voice);
  const isCloned = voice.startsWith('voice_');

  // Free (IndicF5) clones, stored in this browser
  const [cloneMethod, setCloneMethod] = useState<'free' | 'google'>('free');
  const [freeVoices, setFreeVoices] = useState<FreeVoice[]>([]);
  const [cloneProgress, setCloneProgress] = useState('');
  const freeVoice = freeVoices.find((v) => v.id === voice);
  const isFreeVoice = voice.startsWith('free_');

  useEffect(() => {
    loadFreeVoices()
      .then(setFreeVoices)
      .catch(() => setCloneListError('Could not load your free voices from this browser.'));
  }, []);

  const handleDeleteFreeVoice = async (target: FreeVoice) => {
    if (!window.confirm(`Delete the cloned voice "${target.name}"? This cannot be undone.`)) return;
    try {
      await deleteFreeVoice(target.id);
      setFreeVoices((prev) => prev.filter((v) => v.id !== target.id));
      if (voice === target.id) setVoice(profile.recommendedVoice);
    } catch {
      setCloneListError('Could not delete that voice. Try again.');
    }
  };

  const voiceLabel = freeVoice?.name || clonedVoice?.name || (isCloned || isFreeVoice ? 'Cloned voice' : voice);

  useEffect(() => {
    fetch('/api/voices')
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        setClonedVoices(data.voices);
      })
      .catch(() => setCloneListError('Could not load your cloned voices.'));
  }, []);

  const handleDeleteVoice = async (target: ClonedVoice) => {
    if (!window.confirm(`Delete the cloned voice "${target.name}"? This cannot be undone.`)) return;
    setCloneListError('');
    const response = await fetch(`/api/voices/${encodeURIComponent(target.id)}`, { method: 'DELETE' }).catch(() => null);
    if (!response?.ok) {
      setCloneListError('Could not delete that voice. Try again.');
      return;
    }
    setClonedVoices((prev) => prev.filter((v) => v.id !== target.id));
    if (voice === target.id) setVoice(profile.recommendedVoice);
  };

  // A script sent over in a link, for example from Claude
  const [linkNote, setLinkNote] = useState('');
  const [linkedVoice, setLinkedVoice] = useState('');

  useEffect(() => {
    const openLink = () => {
      const hash = window.location.hash;
      decodeDraft(hash)
        .then((draft) => {
          if (!draft) return;
          window.history.replaceState(null, '', window.location.pathname);
          setScript(draft.script);
          setActivePresetId('custom');
          setActiveSection('studio');
          const pace = PACE_OPTIONS.find((p) => p === draft.pace);
          const energy = ENERGY_OPTIONS.find((o) => o === draft.energy);
          if (pace) setPaceLabel(pace);
          if (energy) setEnergyLabel(energy);
          setLinkedVoice(draft.voice ?? '');
          setLinkNote('Script loaded from your link. Check it, then convert.');
        })
        .catch(() => setLinkNote('That link is incomplete or damaged. Ask for a new one.'));
    };
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => window.removeEventListener('hashchange', openLink);
  }, []);

  // Cloned voices load a moment later, so keep looking until the named one appears.
  useEffect(() => {
    if (!linkedVoice) return;
    const name = linkedVoice.toLowerCase();
    const match = [...VOICE_OPTIONS.map((v) => ({ id: v.id as string, name: v.label as string })), ...freeVoices, ...clonedVoices].find(
      (v) => v.name.toLowerCase() === name
    );
    if (!match) return;
    setVoice(match.id);
    setLinkedVoice('');
  }, [linkedVoice, freeVoices, clonedVoices]);

  // Manglish script adapter drawer state
  const [showAdapter, setShowAdapter] = useState(false);
  const [adapterIdea, setAdapterIdea] = useState('');
  const [isAdapting, setIsAdapting] = useState(false);
  const [adapterError, setAdapterError] = useState<string | null>(null);

  // Generation & Takes library state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [takes, setTakes] = useState<TakeRecord[]>([]);
  const [activeTake, setActiveTake] = useState<TakeRecord | null>(null);
  const [playingListTakeId, setPlayingListTakeId] = useState<string | null>(null);
  const [pauseWaveformSignal, setPauseWaveformSignal] = useState(0);

  // Refs for media coordination
  const refVideoEl = useRef<HTMLVideoElement | null>(null);
  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const listAudioRef = useRef<HTMLAudioElement | null>(null);
  const listAudioUrlRef = useRef<string | null>(null);

  // Load saved takes from IndexedDB on mount
  useEffect(() => {
    void loadAllTakes().then((stored) => {
      if (stored.length > 0) {
        setTakes(stored);
        setActiveTake(stored[0]);
      }
    });
  }, []);

  // Revoke any active list playback URL on unmount
  useEffect(() => {
    return () => {
      if (listAudioUrlRef.current) URL.revokeObjectURL(listAudioUrlRef.current);
    };
  }, []);

  const stopOriginalMedia = () => {
    if (refVideoEl.current && !refVideoEl.current.paused) refVideoEl.current.pause();
  };

  const stopListAudio = () => {
    if (listAudioRef.current) {
      listAudioRef.current.pause();
      listAudioRef.current = null;
    }
    if (listAudioUrlRef.current) {
      URL.revokeObjectURL(listAudioUrlRef.current);
      listAudioUrlRef.current = null;
    }
    setPlayingListTakeId(null);
  };

  const handleToggleOriginal = () => {
    const el = refVideoEl.current;
    if (!el) return;
    if (el.paused) {
      stopListAudio();
      setPauseWaveformSignal((s) => s + 1);
      void el.play();
    } else {
      el.pause();
    }
  };

  const handleJumpToTime = (seconds: number) => {
    setActiveSection('studio');
    window.setTimeout(() => {
      const el = refVideoEl.current;
      if (!el) return;
      stopListAudio();
      setPauseWaveformSignal((s) => s + 1);
      el.currentTime = seconds;
      void el.play();
    }, 60);
  };

  const handleReanalyze = async () => {
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const response = await postJson('/api/analyze-reference', {}, 'Request failed.');
      const data = await response.json();
      const nextProfile = data.profile as VoiceProfile;
      setProfile(nextProfile);
      setStyleDirection(nextProfile.styleDirection);
      if (VOICE_OPTIONS.some((v) => v.id === nextProfile.recommendedVoice)) {
        setVoice(nextProfile.recommendedVoice);
      }
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Voice analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = SCRIPT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setScript(preset.text);
    setGenerateError(null);
  };

  const handleClearScript = () => {
    setScript('');
    setActivePresetId('custom');
    setGenerateError(null);
    scriptTextareaRef.current?.focus();
  };

  const handleInsertCue = (cue: string) => {
    const textarea = scriptTextareaRef.current;
    if (!textarea) {
      setScript((prev) => `${prev.trim()} ${cue} `);
      return;
    }
    const start = textarea.selectionStart ?? script.length;
    const end = textarea.selectionEnd ?? script.length;
    const spacer = start > 0 && script[start - 1] !== ' ' ? ' ' : '';
    const nextValue = `${script.slice(0, start)}${spacer}${cue} ${script.slice(end)}`;
    setScript(nextValue);
    setActivePresetId('custom');
    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + spacer.length + cue.length + 1;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleAdaptScript = async () => {
    if (!adapterIdea.trim()) return;
    setIsAdapting(true);
    setAdapterError(null);
    try {
      const response = await postJson('/api/adapt-script', { idea: adapterIdea.trim(), styleDirection }, 'Request failed.');
      const data = await response.json();
      setScript(data.script);
      setActivePresetId('custom');
      setShowAdapter(false);
      setAdapterIdea('');
    } catch (err) {
      setAdapterError(err instanceof Error ? err.message : 'Script rewrite failed.');
    } finally {
      setIsAdapting(false);
    }
  };

  const handleGenerate = async () => {
    const trimmed = script.trim();
    if (!trimmed) {
      setGenerateError('Type Malayalam or English text before converting to voice.');
      setActiveSection('studio');
      scriptTextareaRef.current?.focus();
      return;
    }
    setActiveSection('studio');
    setIsGenerating(true);
    setGenerateError(null);
    stopOriginalMedia();
    stopListAudio();

    try {
      if (isFreeVoice) {
        if (!freeVoice) throw new Error('That cloned voice is not saved in this browser. Choose another voice.');
        const { wav, seconds } = await speakWithFreeVoice(freeVoice, trimmed, (part, total) =>
          setCloneProgress(`Cloning part ${part} of ${total}. This can take a minute or more.`)
        );
        const freeTake: TakeRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
          script: trimmed,
          voice,
          voiceLabel,
          model: 'indicf5',
          paceLabel,
          energyLabel,
          styleDirection,
          durationSec: seconds,
          mimeType: 'audio/wav',
          audioBase64: await blobToBase64(wav),
          hasBlob: true,
        };
        setActiveTake(freeTake);
        setTakes((prev) => [freeTake, ...prev]);
        void saveTake(freeTake);
        return;
      }
      const response = await postJson('/api/synthesize', {
          text: trimmed,
          voice,
          model,
          // The reel's style describes a male speaker, so don't push it onto a cloned or female voice.
          styleDirection: (isCloned || isFemaleVoice) && styleDirection === profile.styleDirection ? '' : styleDirection,
          language: profile.languageCode || 'ml-IN',
          paceLabel,
          energyLabel,
        }, 'Request failed.');
      const audioBlob = await response.blob();
      const audioBase64 = await blobToBase64(audioBlob);

      const newTake: TakeRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
        script: trimmed,
        voice: response.headers.get('X-Take-Voice') || voice,
        voiceLabel,
        model: (response.headers.get('X-Take-Model') as TtsModel) || model,
        paceLabel,
        energyLabel,
        styleDirection,
        durationSec: Number(response.headers.get('X-Take-Duration')) || estimateReadSeconds(trimmed),
        mimeType: audioBlob.type || 'audio/wav',
        audioBase64,
        hasBlob: true,
      };

      setActiveTake(newTake);
      setTakes((prev) => [newTake, ...prev]);
      void saveTake(newTake);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : 'Voice conversion failed.');
    } finally {
      setCloneProgress('');
      setIsGenerating(false);
    }
  };

  const handlePlayTakeFromList = (take: TakeRecord) => {
    if (!take.audioBase64) return;
    if (playingListTakeId === take.id) {
      stopListAudio();
      return;
    }
    stopOriginalMedia();
    stopListAudio();
    setPauseWaveformSignal((s) => s + 1);

    const blob = base64ToBlob(take.audioBase64, take.mimeType || 'audio/wav');
    const url = URL.createObjectURL(blob);
    listAudioUrlRef.current = url;
    const audio = new Audio(url);
    listAudioRef.current = audio;
    setPlayingListTakeId(take.id);
    audio.onended = () => {
      stopListAudio();
    };
    audio.onerror = () => {
      stopListAudio();
    };
    void audio.play();
  };

  const handleLoadTakeInStudio = (take: TakeRecord) => {
    stopListAudio();
    setActiveTake(take);
    setScript(take.script);
    setVoice(take.voice);
    if (take.model !== 'indicf5') setModel(take.model);
    setPaceLabel(take.paceLabel);
    setEnergyLabel(take.energyLabel);
    setStyleDirection(take.styleDirection);
    setActivePresetId('custom');
    setActiveSection('studio');
  };

  const handleDeleteTake = async (id: string) => {
    if (playingListTakeId === id) stopListAudio();
    if (activeTake?.id === id) {
      const nextActive = takes.find((t) => t.id !== id) || null;
      setActiveTake(nextActive);
    }
    setTakes((prev) => prev.filter((t) => t.id !== id));
    await deleteTake(id).catch(() => {});
  };

  const estimatedSec = estimateReadSeconds(script);
  const wordCount = script.trim() ? script.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length : 0;

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onGenerate={handleGenerate}
        isGenerating={isGenerating}
        canGenerate={script.trim().length > 0}
        takesCount={takes.length}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        {activeSection === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-10 lg:gap-12 items-start">
            {/* Left column: Fixed reference video & analyzed vocal profile */}
            <ReferencePanel
              videoUrl={DEFAULT_REFERENCE_VIDEO_URL}
              fileName={DEFAULT_REFERENCE_FILE_NAME}
              profile={profile}
              isAnalyzing={isAnalyzing}
              analyzeError={analyzeError}
              onReanalyze={handleReanalyze}
              videoRef={refVideoEl}
              onPlayingChange={(playing) => {
                setIsOriginalPlaying(playing);
                if (playing) {
                  stopListAudio();
                  setPauseWaveformSignal((s) => s + 1);
                }
              }}
              onOpenProfile={() => setActiveSection('profile')}
            />

            {/* Right column: Malayalam Text-to-Speech studio */}
            <section className="order-first lg:order-none flex flex-col gap-7 min-w-0">
              {/* Heading */}
              <div>
                <h1 className="studio-heading text-2xl sm:text-[34px] font-semibold tracking-tight leading-[1.15] text-[#F2F4F8]">
                  Malayalam text to voice
                </h1>
                <p className="mt-2 max-w-[62ch] text-sm text-[#9AA3B5] leading-relaxed">
                  Type or paste Malayalam text below and convert it directly into natural speech matched to the reference creator voice.
                </p>
              </div>

              {linkNote && (
                <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-[#A3F026]/50 bg-[#A3F026]/[0.08] px-4 py-3 text-sm text-[#F2F4F8]">
                  <span>
                    {linkNote}
                    {linkedVoice && ` The voice "${linkedVoice}" isn't saved on this device, so choose one below.`}
                  </span>
                  <button
                    type="button"
                    aria-label="Dismiss"
                    onClick={() => {
                      setLinkNote('');
                      setLinkedVoice('');
                    }}
                    className="text-[#9AA3B5] hover:text-[#F2F4F8] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Script Editor section (primary input first) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12161F] p-1 border border-white/[0.08]">
                    {SCRIPT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          activePresetId === preset.id
                            ? 'bg-[#1F2636] text-[#F2F4F8]'
                            : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdapter((v) => !v);
                        setAdapterError(null);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <PenLine className="h-3.5 w-3.5 text-[#A3F026]" />
                      <span>Write in Manglish</span>
                    </button>

                    {script.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearScript}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-[#9AA3B5] hover:bg-white/[0.05] hover:text-[#F2F4F8] whitespace-nowrap cursor-pointer transition-colors"
                        title="Clear text to type new Malayalam script"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional inline Manglish script writer */}
                {showAdapter && (
                  <div className="rounded-xl border border-white/[0.1] bg-[#12161F] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <label htmlFor="manglish-idea" className="text-xs font-medium text-[#F2F4F8]">
                        Describe your topic or paste English text
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAdapter(false)}
                        aria-label="Close script writer"
                        className="text-[#687387] hover:text-[#F2F4F8] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <textarea
                      id="manglish-idea"
                      rows={2}
                      value={adapterIdea}
                      onChange={(e) => setAdapterIdea(e.target.value)}
                      placeholder="e.g. Explain why consistency beats viral reels for small businesses in Kerala."
                      className="w-full resize-none rounded-lg border border-white/[0.1] bg-[#0B0E14] px-3 py-2.5 text-sm text-[#F2F4F8] placeholder-[#687387] focus:border-[#A3F026] focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-red-400">{adapterError || ''}</span>
                      <button
                        type="button"
                        onClick={handleAdaptScript}
                        disabled={isAdapting || !adapterIdea.trim()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#A3F026] px-3.5 text-xs font-semibold text-[#0B0E14] hover:bg-[#B2F542] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        {isAdapting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Writing...</span>
                          </>
                        ) : (
                          <span>Draft Malayalam script</span>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-white/[0.08] bg-[#12161F] overflow-hidden focus-within:border-[#A3F026]/60 transition-colors">
                  <textarea
                    ref={scriptTextareaRef}
                    value={script}
                    onChange={(e) => {
                      setScript(e.target.value);
                      setActivePresetId('custom');
                    }}
                    rows={5}
                    maxLength={4000}
                    lang="ml"
                    placeholder="മലയാളം text ഇവിടെ type ചെയ്യൂ... (Type Malayalam or Manglish script here)"
                    aria-label="Malayalam text to speech script"
                    className="font-ml w-full resize-y bg-transparent px-4 py-4 text-[16px] leading-[1.75] text-[#F2F4F8] placeholder-[#687387] focus:outline-none min-h-[150px]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-[#0E121A] px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[#687387] mr-1">Insert cue:</span>
                      {CUE_SNIPPETS.map((cue) => (
                        <button
                          key={cue}
                          type="button"
                          onClick={() => handleInsertCue(cue)}
                          className="rounded-md bg-white/[0.05] px-2 py-1 font-mono text-[11px] text-[#D4DAE6] hover:bg-white/[0.1] cursor-pointer transition-colors"
                        >
                          {cue.trim() === '—' ? 'pause' : cue}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 font-mono text-[11px] text-[#9AA3B5] tabular">
                        <span>{wordCount} words</span>
                        <span aria-hidden="true">·</span>
                        <span>~{estimatedSec}s</span>
                        <span aria-hidden="true">·</span>
                        <span>{script.length}/4000</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline Convert CTA right below the Malayalam text box */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-[#9AA3B5]">
                    {cloneProgress || `Output: 24 kHz studio WAV · ${voiceLabel}${isFreeVoice ? ' · Free clone' : ` · ${paceLabel}`}`}
                  </p>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={isGenerating || !script.trim()}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#A3F026] px-5 text-sm font-semibold text-[#0B0E14] whitespace-nowrap cursor-pointer transition-colors hover:bg-[#B2F542] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Converting to voice...</span>
                      </>
                    ) : (
                      <span>Convert to Voice</span>
                    )}
                  </button>
                </div>
              </div>

              {generateError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 leading-relaxed">
                  {generateError}
                </div>
              )}

              {/* Waveform Player / A-B Compare */}
              <WaveformPlayer
                take={activeTake}
                isGenerating={isGenerating}
                onCompareOriginal={handleToggleOriginal}
                isOriginalPlaying={isOriginalPlaying}
                pauseSignal={pauseWaveformSignal}
              />

              {/* Voice Direction Controls (flat, hairline divided, zero card-within-card nesting) */}
              <div className="border-t border-white/[0.08] pt-6 space-y-6">
                {/* Base Voice Selector */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F2F4F8]">Base voice</span>
                    <span className="text-xs text-[#9AA3B5]">
                      Recommended: {profile.recommendedVoice}
                    </span>
                  </div>

                  {showAllVoices && (
                    <div className="flex gap-1.5" role="group" aria-label="Filter voices">
                      {(['All', 'Male', 'Female'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={genderFilter === g}
                          onClick={() => setGenderFilter(g)}
                          className={`h-8 rounded-lg px-3 text-xs font-medium cursor-pointer transition-colors ${
                            genderFilter === g ? 'bg-[#1F2635] text-[#F2F4F8]' : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {visibleVoices.map((option) => {
                      const selected = voice === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setVoice(option.id)}
                          className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#A3F026] bg-[#A3F026]/[0.08] text-[#F2F4F8]'
                              : 'border-white/[0.08] bg-[#12161F] text-[#D4DAE6] hover:border-white/[0.18]'
                          }`}
                        >
                          <span className="text-xs font-semibold">{option.label}</span>
                          <span className="mt-0.5 text-[11px] text-[#9AA3B5] leading-tight">
                            {option.gender} · {option.trait}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    aria-expanded={showAllVoices}
                    onClick={() => setShowAllVoices((open) => !open)}
                    className="h-9 w-full rounded-lg border border-white/[0.1] text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] cursor-pointer transition-colors"
                  >
                    {showAllVoices ? 'Show fewer voices' : `Show all ${VOICE_OPTIONS.length} voices`}
                  </button>
                </div>

                {/* Cloned voices */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#F2F4F8]">Cloned voices</span>
                    {!showClone && (
                      <button
                        type="button"
                        onClick={() => setShowClone(true)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#D4DAE6] hover:bg-white/[0.05] whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Mic className="h-3.5 w-3.5 text-[#A3F026]" />
                        <span>Clone a voice</span>
                      </button>
                    )}
                  </div>
                  {cloneListError && <p className="text-xs text-red-400">{cloneListError}</p>}
                  {freeVoices.map((v) => (
                    <div
                      key={v.id}
                      className={`flex items-center rounded-lg border ${
                        voice === v.id ? 'border-[#A3F026] bg-[#A3F026]/[0.08]' : 'border-white/[0.08] bg-[#12161F]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={voice === v.id}
                        onClick={() => setVoice(v.id)}
                        className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-xs font-semibold text-[#F2F4F8] cursor-pointer"
                      >
                        {v.name} <span className="font-normal text-[#9AA3B5]">· Free</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFreeVoice(v)}
                        aria-label={`Delete ${v.name}`}
                        className="p-2.5 text-[#687387] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {isFreeVoice && (
                    <p className="text-xs leading-relaxed text-[#9AA3B5]">
                      Pace, energy and voice direction don't apply to free clones. Up to 1,000 characters per take.
                    </p>
                  )}
                  {clonedVoices.map((v) => (
                    <div
                      key={v.id}
                      className={`flex items-center rounded-lg border ${
                        voice === v.id ? 'border-[#A3F026] bg-[#A3F026]/[0.08]' : 'border-white/[0.08] bg-[#12161F]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={voice === v.id}
                        onClick={() => setVoice(v.id)}
                        className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-xs font-semibold text-[#F2F4F8] cursor-pointer"
                      >
                        {v.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVoice(v)}
                        aria-label={`Delete ${v.name}`}
                        className="p-2.5 text-[#687387] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {showClone && (
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#12161F] p-1 border border-white/[0.08]" role="group" aria-label="Cloning method">
                      {(['free', 'google'] as const).map((method) => (
                        <button
                          key={method}
                          type="button"
                          aria-pressed={cloneMethod === method}
                          onClick={() => setCloneMethod(method)}
                          className={`rounded-md py-2 text-xs font-medium cursor-pointer transition-colors ${
                            cloneMethod === method ? 'bg-[#1F2636] text-[#F2F4F8]' : 'text-[#9AA3B5] hover:text-[#F2F4F8]'
                          }`}
                        >
                          {method === 'free' ? 'Free (IndicF5)' : 'Google (paid)'}
                        </button>
                      ))}
                    </div>
                  )}
                  {showClone && cloneMethod === 'free' && (
                    <FreeClonePanel
                      onClose={() => setShowClone(false)}
                      onCreated={(created) => {
                        setFreeVoices((prev) => [created, ...prev]);
                        setVoice(created.id);
                        setShowClone(false);
                      }}
                    />
                  )}
                  {showClone && cloneMethod === 'google' && (
                    <CloneVoicePanel
                      onClose={() => setShowClone(false)}
                      onCreated={(created) => {
                        setClonedVoices((prev) => [created, ...prev]);
                        setVoice(created.id);
                        setShowClone(false);
                      }}
                    />
                  )}
                </div>

                {/* Pace, Energy, Model */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[#9AA3B5]">Pace</span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#12161F] p-1 border border-white/[0.08]">
                      {PACE_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPaceLabel(opt)}
                          className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            paceLabel === opt
                              ? 'bg-[#1F2636] text-[#F2F4F8]'
                              : 'text-[#687387] hover:text-[#D4DAE6]'
                          }`}
                        >
                          {opt === 'Conversational' ? 'Natural' : opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[#9AA3B5]">Energy</span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#12161F] p-1 border border-white/[0.08]">
                      {ENERGY_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setEnergyLabel(opt)}
                          className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            energyLabel === opt
                              ? 'bg-[#1F2636] text-[#F2F4F8]'
                              : 'text-[#687387] hover:text-[#D4DAE6]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[#9AA3B5]">Synthesis mode</span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#12161F] p-1 border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setModel('gemini-3.8-flash-tts')}
                        className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          model === 'gemini-3.8-flash-tts'
                            ? 'bg-[#1F2636] text-[#F2F4F8]'
                            : 'text-[#687387] hover:text-[#D4DAE6]'
                        }`}
                      >
                        Voice Design
                      </button>
                      <button
                        type="button"
                        onClick={() => setModel('gemini-3.8-flash-lite-tts')}
                        className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          model === 'gemini-3.8-flash-lite-tts'
                            ? 'bg-[#1F2636] text-[#F2F4F8]'
                            : 'text-[#687387] hover:text-[#D4DAE6]'
                        }`}
                      >
                        Fast Draft
                      </button>
                    </div>
                  </div>
                </div>

                {/* Style Direction Prompt */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="style-direction" className="text-xs font-medium text-[#9AA3B5]">
                      Voice direction
                    </label>
                    {styleDirection !== profile.styleDirection && (
                      <button
                        type="button"
                        onClick={() => setStyleDirection(profile.styleDirection)}
                        className="text-xs text-[#9AA3B5] hover:text-[#A3F026] cursor-pointer transition-colors"
                      >
                        Reset to analyzed profile
                      </button>
                    )}
                  </div>
                  <textarea
                    id="style-direction"
                    rows={3}
                    value={styleDirection}
                    onChange={(e) => setStyleDirection(e.target.value)}
                    className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#12161F] px-3.5 py-2.5 text-xs leading-relaxed text-[#D4DAE6] focus:border-[#A3F026]/60 focus:outline-none"
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {activeSection === 'profile' && (
          <VoiceProfileView
            profile={profile}
            fileName={DEFAULT_REFERENCE_FILE_NAME}
            onJumpToTime={handleJumpToTime}
            onUseSegmentInStudio={(segText) => {
              setScript(segText);
              setActivePresetId('custom');
              setActiveSection('studio');
            }}
            onApplyStyleDirection={(style) => {
              setStyleDirection(style);
              setActiveSection('studio');
            }}
          />
        )}

        {activeSection === 'takes' && (
          <TakesView
            takes={takes}
            activeTakeId={activeTake?.id ?? null}
            playingTakeId={playingListTakeId}
            onPlayTake={handlePlayTakeFromList}
            onLoadTakeInStudio={handleLoadTakeInStudio}
            onDeleteTake={handleDeleteTake}
            onGoToStudio={() => setActiveSection('studio')}
          />
        )}
      </main>

      <footer className="border-t border-white/[0.06] bg-[#0B0E14]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#687387]">
          <span>Swara Studio</span>
          <button
            type="button"
            onClick={() => {
              void fetch('/api/logout', { method: 'POST' }).then(() => window.location.reload());
            }}
            className="text-[#9AA3B5] hover:text-[#A3F026] cursor-pointer transition-colors"
          >
            Sign out
          </button>
        </div>
      </footer>
    </div>
  );
}

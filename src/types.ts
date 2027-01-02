export type VoiceName =
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Zephyr'
  | 'Kore'
  | 'Achernar'
  | 'Achird'
  | 'Algenib'
  | 'Algieba'
  | 'Alnilam'
  | 'Aoede'
  | 'Autonoe'
  | 'Callirrhoe'
  | 'Despina'
  | 'Enceladus'
  | 'Erinome'
  | 'Gacrux'
  | 'Iapetus'
  | 'Laomedeia'
  | 'Leda'
  | 'Orus'
  | 'Pulcherrima'
  | 'Rasalgethi'
  | 'Sadachbia'
  | 'Sadaltager'
  | 'Schedar'
  | 'Sulafat'
  | 'Umbriel'
  | 'Vindemiatrix'
  | 'Zubenelgenubi';

export type TtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';

export type PaceOption = 'Measured' | 'Conversational' | 'Upbeat';

export type EnergyOption = 'Calm' | 'Engaged' | 'High';

export type AppSection = 'studio' | 'profile' | 'takes';

export interface TranscriptSegment {
  startSec: number;
  timeLabel: string;
  label: string;
  text: string;
}

export interface VoiceProfile {
  voiceTitle: string;
  summary: string;
  languageMix: string;
  languageCode: string;
  timbre: string;
  pacing: string;
  tone: string;
  accent: string;
  recommendedVoice: VoiceName;
  styleDirection: string;
  deliveryNotes: string[];
  transcript: string;
  segments: TranscriptSegment[];
}

export interface ScriptPreset {
  id: string;
  label: string;
  text: string;
  hint: string;
}

export interface TakeRecord {
  id: string;
  createdAt: number;
  script: string;
  /** Stock voice name or the id of a cloned voice. */
  voice: string;
  voiceLabel?: string;
  model: TtsModel | 'indicf5';
  paceLabel: PaceOption;
  energyLabel: EnergyOption;
  styleDirection: string;
  durationSec: number;
  mimeType: string;
  audioBase64?: string;
  hasBlob: boolean;
}

export interface VoiceOptionInfo {
  id: VoiceName;
  label: string;
  gender: 'Male' | 'Female';
  trait: string;
  bestFor?: string;
}

export interface ClonedVoice {
  id: string;
  name: string;
}

/** A free (IndicF5) clone. Kept only in this browser. */
export interface FreeVoice extends ClonedVoice {
  refAudio: Blob;
  refText: string;
}

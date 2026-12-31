import { ScriptPreset, VoiceOptionInfo, VoiceProfile } from '../types';

export const DEFAULT_REFERENCE_VIDEO_URL = '/api/reference-video';
export const DEFAULT_REFERENCE_FILE_NAME = 'Reference reel';
export const DEFAULT_REFERENCE_DURATION = 79;

export const VOICE_OPTIONS: VoiceOptionInfo[] = [
  {
    id: 'Puck',
    label: 'Puck',
    trait: 'Upbeat, crisp',
    bestFor: 'Explainer reels & hooks',
  },
  {
    id: 'Charon',
    label: 'Charon',
    trait: 'Warm, grounded',
    bestFor: 'Deep storytelling & narration',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    trait: 'Bold, punchy',
    bestFor: 'High-impact ad reads',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    trait: 'Smooth, bright',
    bestFor: 'Friendly tutorials & guides',
  },
  {
    id: 'Kore',
    label: 'Kore',
    trait: 'Clear, balanced',
    bestFor: 'Neutral studio readouts',
  },
];

export const INITIAL_VOICE_PROFILE: VoiceProfile = {
  voiceTitle: 'Kerala Creator Narrator',
  summary:
    'A crisp, conversational young male voice delivering bite-sized marketing concepts in Kerala Malayalam, seamlessly switching to sharp Indian-English terms for clarity and punch.',
  languageMix: 'Malayalam + English',
  languageCode: 'ml-IN',
  timbre: 'Warm medium-low baritone with clean top-end presence',
  pacing: 'Brisk, rhythmic phrasing with crisp micro-pauses before key English terms',
  tone: 'Confident, relatable explainer — never stiff or overly theatrical',
  accent: 'Natural Kerala Malayalam cadence with neutral Indian-English tech terms',
  recommendedVoice: 'Puck',
  styleDirection:
    'Young South Indian male content creator from Kerala speaking natural, conversational Malayalam seamlessly blended with crisp English marketing terms. Warm medium-low voice, clean studio mic proximity, upbeat explainer rhythm with subtle emphasis on numbers and key English phrases, ending phrases with grounded, friendly confidence.',
  deliveryNotes: [
    'Code-switches smoothly between Malayalam grammar and standalone English terms (leads, CTR, CPL, ROAS, A/B test, scale).',
    'Uses tight conversational pauses to highlight contrast ("ആഡ് ഓഫ് ചെയ്യുകയല്ല" vs "ഡേറ്റ നോക്കി improve ചെയ്യുക").',
    'Keeps energy steady and approachable, raising pitch slightly only on hooks and the final comment prompt.',
  ],
  transcript:
    'ഒരു ഉദാഹരണം പറയാം. ഒരു ad ഇട്ടു. ആദ്യത്തെ week ദിവസവും 20 leads കിട്ടി. രണ്ടാമത്തെ week ആയപ്പോൾ 2 leads മാത്രം. Result കുറവാണ്. Ad off ചെയ്തു. പിന്നെ പുതിയ ad ഇട്ടു. ഇങ്ങനെയാണോ നിങ്ങൾ campaign ചെയ്യുന്നത്?\n\nഅങ്ങനെയെങ്കിൽ performance marketers എന്താണ് ചെയ്യുന്നതെന്ന് നോക്കാം. Performance marketing എന്ന് പറഞ്ഞാൽ ad ഇട്ട് result നോക്കുന്നത് മാത്രമല്ല. ആദ്യം ഒരു goal set ചെയ്യും. Leads വേണോ, sales വേണോ? അതനുസരിച്ച് campaign run ചെയ്യും.\n\nപിന്നെ വരുന്ന data നോക്കും. എത്ര പേർ ad കണ്ടു — reach, impressions. എത്ര പേർ click ചെയ്തു — CTR, CPC. എത്ര leads കിട്ടി — conversion. ഒരു lead-ന് എത്ര ചിലവായി — CPL. Sales ആണെങ്കിൽ ഒരു sale കിട്ടാൻ എത്ര spend ആയി — CPA. Revenue എത്ര വന്നു? Spend-നോട് compare ചെയ്താൽ എത്ര return കിട്ടി — ROAS.\n\nഇതൊക്കെ നോക്കി എവിടെയാണ് problem എന്ന് മനസ്സിലാക്കും. പിന്നെ campaign-ൽ മാറ്റം വരുത്തും. വീണ്ടും test ചെയ്യും. Result better ആണെങ്കിൽ അതിനെ scale ചെയ്യും. Goal, Run, Measure, Optimize, Scale — ഇതാണ് performance marketing.\n\nഒരു result കുറഞ്ഞതുകൊണ്ട് ad off ചെയ്യുകയല്ല. Data നോക്കി എന്താണ് work ചെയ്യുന്നത് എന്ന് മനസ്സിലാക്കി, result improve ചെയ്യുന്നതാണ് performance marketing. So, ഇതേ കാര്യം ഇതിനുമുമ്പേ അറിയാമായിരുന്നവർ കമന്റ് ചെയ്യൂ!',
  segments: [
    {
      startSec: 0,
      timeLabel: '00:00',
      label: 'Example',
      text: 'ഒരു ഉദാഹരണം പറയാം. ഒരു ad ഇട്ടു. ആദ്യത്തെ week ദിവസവും 20 leads കിട്ടി. രണ്ടാമത്തെ week ആയപ്പോൾ 2 leads മാത്രം. Result കുറവാണ്. Ad off ചെയ്തു. പിന്നെ പുതിയ ad ഇട്ടു. ഇങ്ങനെയാണോ നിങ്ങൾ campaign ചെയ്യുന്നത്?',
    },
    {
      startSec: 14,
      timeLabel: '00:14',
      label: 'Marketer',
      text: 'അങ്ങനെയെങ്കിൽ performance marketers എന്താണ് ചെയ്യുന്നതെന്ന് നോക്കാം. Performance marketing എന്ന് പറഞ്ഞാൽ ad ഇട്ട് result നോക്കുന്നത് മാത്രമല്ല.',
    },
    {
      startSec: 23,
      timeLabel: '00:23',
      label: 'Goal',
      text: 'ആദ്യം ഒരു goal set ചെയ്യും. Leads വേണോ, sales വേണോ? അതനുസരിച്ച് campaign run ചെയ്യും.',
    },
    {
      startSec: 29,
      timeLabel: '00:29',
      label: 'Data',
      text: 'പിന്നെ വരുന്ന data നോക്കും. എത്ര പേർ ad കണ്ടു — reach, impressions. എത്ര പേർ click ചെയ്തു — CTR, CPC. എത്ര leads കിട്ടി — conversion. ഒരു lead-ന് എത്ര ചിലവായി — CPL. Sales ആണെങ്കിൽ ഒരു sale കിട്ടാൻ എത്ര spend ആയി — CPA. Revenue എത്ര വന്നു? Spend-നോട് compare ചെയ്താൽ എത്ര return കിട്ടി — ROAS.',
    },
    {
      startSec: 51,
      timeLabel: '00:51',
      label: 'Optimize',
      text: 'ഇതൊക്കെ നോക്കി എവിടെയാണ് problem എന്ന് മനസ്സിലാക്കും. പിന്നെ campaign-ൽ മാറ്റം വരുത്തും. വീണ്ടും test ചെയ്യും. Result better ആണെങ്കിൽ അതിനെ scale ചെയ്യും.',
    },
    {
      startSec: 60,
      timeLabel: '01:00',
      label: 'Loop',
      text: 'Goal, Run, Measure, Optimize, Scale — ഇതാണ് performance marketing.',
    },
    {
      startSec: 65,
      timeLabel: '01:05',
      label: 'Result',
      text: 'ഒരു result കുറഞ്ഞതുകൊണ്ട് ad off ചെയ്യുകയല്ല. Data നോക്കി എന്താണ് work ചെയ്യുന്നത് എന്ന് മനസ്സിലാക്കി, result improve ചെയ്യുന്നതാണ് performance marketing.',
    },
    {
      startSec: 74,
      timeLabel: '01:14',
      label: 'Your turn',
      text: 'So, ഇതേ കാര്യം ഇതിനുമുമ്പേ അറിയാമായിരുന്നവർ കമന്റ് ചെയ്യൂ!',
    },
  ],
};

export const SCRIPT_PRESETS: ScriptPreset[] = [
  {
    id: 'intro',
    label: 'Original Intro',
    hint: 'Direct match for 00:00–00:14 of the uploaded reel',
    text: 'ഒരു ഉദാഹരണം പറയാം. ഒരു ad ഇട്ടു. ആദ്യത്തെ week ദിവസവും 20 leads കിട്ടി. <breath> രണ്ടാമത്തെ week ആയപ്പോൾ 2 leads മാത്രം. Result കുറവാണ്. Ad off ചെയ്തു. പിന്നെ പുതിയ ad ഇട്ടു. ഇങ്ങനെയാണോ നിങ്ങൾ campaign ചെയ്യുന്നത്?',
  },
  {
    id: 'framework',
    label: 'Framework Loop',
    hint: 'Core takeaway and closing CTA from 01:00–01:19',
    text: 'Goal, Run, Measure, Optimize, Scale — ഇതാണ് performance marketing. <breath> ഒരു result കുറഞ്ഞതുകൊണ്ട് ad off ചെയ്യുകയല്ല. Data നോക്കി എന്താണ് work ചെയ്യുന്നത് എന്ന് മനസ്സിലാക്കി, result improve ചെയ്യുന്നതാണ് performance marketing. So, ഇതേ കാര്യം ഇതിനുമുമ്പേ അറിയാമായിരുന്നവർ കമന്റ് ചെയ്യൂ!',
  },
  {
    id: 'full',
    label: 'Full Script',
    hint: 'Complete 79-second Malayalam and English script',
    text: INITIAL_VOICE_PROFILE.transcript,
  },
  {
    id: 'custom',
    label: 'New Reel Idea',
    hint: 'Try a fresh hook in the exact same creator voice',
    text: 'ഒരു small business തുടങ്ങുമ്പോൾ ആദ്യം ശ്രദ്ധിക്കേണ്ട ഒരു കാര്യം പറയാം. <breath> എല്ലാവരും product നന്നാക്കാൻ നോക്കും, പക്ഷേ audience-നെ മനസ്സിലാക്കാൻ മറന്നുപോകും. Right audience, right message — അപ്പോൾ sales തനിയെ വരും. നിങ്ങളുടെ അഭിപ്രായം comment ചെയ്യൂ!',
  },
];

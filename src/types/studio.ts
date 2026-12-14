export type TrackColor = 'cyan' | 'magenta' | 'lime' | 'purple' | 'amber' | 'orange';

export type TrackIcon = 'drums' | 'synth' | 'mic' | 'audio' | 'bass' | 'fx';

export type FilterPreset = 'none' | 'underwater' | 'radio' | 'bright' | 'telephone';

export type VoiceFxPreset = 'clean' | 'chipmunk' | 'monster' | 'robot' | 'alien';

export interface TrackEffects {
  echo: number;       // 0 to 1
  reverb: number;     // 0 to 1
  bassBoost: number;  // 0 to 1
  filter: FilterPreset;
  voiceFx: VoiceFxPreset;
}

export const DEFAULT_TRACK_EFFECTS: TrackEffects = {
  echo: 0,
  reverb: 0,
  bassBoost: 0,
  filter: 'none',
  voiceFx: 'clean',
};

export type DrumInstrumentId =
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'openhat'
  | 'clap'
  | 'tom'
  | 'zap';

export interface DrumPattern {
  steps: number; // 16 steps = 1 bar (4 beats)
  bpmRendered: number;
  name: string;
  grid: Record<DrumInstrumentId, boolean[]>;
}

export type MelodyInstrumentId =
  | 'grand-piano'
  | 'electric-piano'
  | 'neon-synth'
  | 'sub-bass'
  | 'pluck-guitar'
  | 'bell-chimes'
  | 'dream-pad'
  | 'chiptune-8bit';

export type MusicalScaleId = 'major' | 'minor' | 'pentatonic' | 'blues';

export type NoteHoldMode = 'short' | 'normal' | 'smooth';

export interface MelodyPattern {
  steps: number; // 16 steps = 1 bar (4 beats)
  bpmRendered: number;
  name: string;
  instrumentId: MelodyInstrumentId;
  rootNote: number; // 0 = C, 1 = C#, ..., 11 = B
  scale: MusicalScaleId;
  octave: number; // 2 to 6
  noteHold: NoteHoldMode;
  /** 8 rows (index 0 = highest note in octave, index 7 = root note), each with `steps` booleans */
  grid: boolean[][];
}

export type ClipSourceType = 'drum-beat' | 'melody' | 'loop' | 'synth' | 'mic' | 'import';

export interface Clip {
  id: string;
  name: string;
  audioAssetId: string;
  startBeat: number;
  durationBeats: number;
  offsetSeconds: number;
  sourceDurationSeconds: number;
  loopable: boolean;
  gain: number;
  fadeInBeats?: number;
  fadeOutBeats?: number;
  sourceType: ClipSourceType;
  drumPattern?: DrumPattern;
  melodyPattern?: MelodyPattern;
  loopPresetId?: string;
}

export interface Track {
  id: string;
  name: string;
  color: TrackColor;
  icon: TrackIcon;
  volume: number; // 0 to 1.25
  pan: number;    // -1 to 1
  muted: boolean;
  solo: boolean;
  effects: TrackEffects;
  clips: Clip[];
}

export interface Project {
  id: string;
  name: string;
  bpm: number;
  totalBeats: number;
  loopEnabled: boolean;
  loopStartBeat: number;
  loopEndBeat: number;
  masterVolume: number;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export interface AudioAsset {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  duration: number;
  peaks: number[];
  buffer?: AudioBuffer;
}

export interface ProjectSummary {
  id: string;
  name: string;
  bpm: number;
  trackCount: number;
  clipCount: number;
  updatedAt: number;
  createdAt: number;
}

export interface TrackColorStyle {
  hex: string;
  bg: string;
  bgSoft: string;
  border: string;
  text: string;
  glow: string;
  waveFill: string;
  badge: string;
}

export const TRACK_COLORS: Record<TrackColor, TrackColorStyle> = {
  cyan: {
    hex: '#00f5ff',
    bg: 'bg-cyan-400',
    bgSoft: 'bg-cyan-500/18',
    border: 'border-cyan-400/70',
    text: 'text-cyan-300',
    glow: 'shadow-[0_0_16px_rgba(0,245,255,0.28)]',
    waveFill: '#22d3ee',
    badge: 'bg-cyan-400/20 text-cyan-200 border-cyan-400/40',
  },
  magenta: {
    hex: '#ff2bd6',
    bg: 'bg-fuchsia-500',
    bgSoft: 'bg-fuchsia-500/18',
    border: 'border-fuchsia-400/70',
    text: 'text-fuchsia-300',
    glow: 'shadow-[0_0_16px_rgba(255,43,214,0.28)]',
    waveFill: '#f472b6',
    badge: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
  },
  lime: {
    hex: '#39ff14',
    bg: 'bg-lime-400',
    bgSoft: 'bg-lime-400/18',
    border: 'border-lime-400/70',
    text: 'text-lime-300',
    glow: 'shadow-[0_0_16px_rgba(57,255,20,0.25)]',
    waveFill: '#84cc16',
    badge: 'bg-lime-400/20 text-lime-200 border-lime-400/40',
  },
  purple: {
    hex: '#a855f7',
    bg: 'bg-purple-500',
    bgSoft: 'bg-purple-500/20',
    border: 'border-purple-400/70',
    text: 'text-purple-300',
    glow: 'shadow-[0_0_16px_rgba(168,85,247,0.3)]',
    waveFill: '#c084fc',
    badge: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
  },
  amber: {
    hex: '#ffb800',
    bg: 'bg-amber-400',
    bgSoft: 'bg-amber-400/18',
    border: 'border-amber-400/70',
    text: 'text-amber-300',
    glow: 'shadow-[0_0_16px_rgba(255,184,0,0.28)]',
    waveFill: '#fbbf24',
    badge: 'bg-amber-400/20 text-amber-200 border-amber-400/40',
  },
  orange: {
    hex: '#ff6b2b',
    bg: 'bg-orange-500',
    bgSoft: 'bg-orange-500/18',
    border: 'border-orange-400/70',
    text: 'text-orange-300',
    glow: 'shadow-[0_0_16px_rgba(255,107,43,0.28)]',
    waveFill: '#fb923c',
    badge: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  },
};

export const TRACK_COLOR_ORDER: TrackColor[] = [
  'cyan',
  'magenta',
  'lime',
  'purple',
  'amber',
  'orange',
];

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function beatsToSeconds(beats: number, bpm: number): number {
  return (beats * 60) / bpm;
}

export function secondsToBeats(seconds: number, bpm: number): number {
  return (seconds * bpm) / 60;
}

export function hasActiveEffects(fx: TrackEffects): boolean {
  return (
    fx.echo > 0.01 ||
    fx.reverb > 0.01 ||
    fx.bassBoost > 0.01 ||
    fx.filter !== 'none' ||
    fx.voiceFx !== 'clean'
  );
}

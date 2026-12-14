import type {
  MelodyInstrumentId,
  MelodyPattern,
  MusicalScaleId,
  NoteHoldMode,
} from '../types/studio';
import { midiToFrequency } from './synthEngine';

export interface MelodyInstrumentMeta {
  id: MelodyInstrumentId;
  name: string;
  shortName: string;
  emoji: string;
  color: string;
  defaultOctave: number;
  defaultHold: NoteHoldMode;
}

export const MELODY_INSTRUMENTS: MelodyInstrumentMeta[] = [
  {
    id: 'grand-piano',
    name: 'Grand Piano',
    shortName: 'Piano',
    emoji: '🎹',
    color: '#38bdf8',
    defaultOctave: 4,
    defaultHold: 'normal',
  },
  {
    id: 'electric-piano',
    name: 'Electric Piano',
    shortName: 'E-Piano',
    emoji: '✨',
    color: '#a855f7',
    defaultOctave: 4,
    defaultHold: 'smooth',
  },
  {
    id: 'neon-synth',
    name: 'Neon Synth',
    shortName: 'Synth',
    emoji: '⚡',
    color: '#00f5ff',
    defaultOctave: 4,
    defaultHold: 'normal',
  },
  {
    id: 'sub-bass',
    name: 'Sub Bass',
    shortName: 'Bass',
    emoji: '🔊',
    color: '#ff2bd6',
    defaultOctave: 2,
    defaultHold: 'normal',
  },
  {
    id: 'pluck-guitar',
    name: 'Pluck Guitar',
    shortName: 'Guitar',
    emoji: '🎸',
    color: '#ff6b2b',
    defaultOctave: 3,
    defaultHold: 'short',
  },
  {
    id: 'bell-chimes',
    name: 'Bell Chimes',
    shortName: 'Bells',
    emoji: '🔔',
    color: '#ffb800',
    defaultOctave: 5,
    defaultHold: 'normal',
  },
  {
    id: 'dream-pad',
    name: 'Dream Pad',
    shortName: 'Pad',
    emoji: '🌌',
    color: '#c084fc',
    defaultOctave: 4,
    defaultHold: 'smooth',
  },
  {
    id: 'chiptune-8bit',
    name: '8-Bit Arcade',
    shortName: '8-Bit',
    emoji: '👾',
    color: '#39ff14',
    defaultOctave: 4,
    defaultHold: 'short',
  },
];

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export interface MusicalScaleMeta {
  id: MusicalScaleId;
  label: string;
  mood: string;
  /** 8 ascending semitone offsets from the root note */
  intervals: number[];
}

export const MUSICAL_SCALES: MusicalScaleMeta[] = [
  {
    id: 'pentatonic',
    label: 'Pentatonic',
    mood: 'Easy!',
    intervals: [0, 2, 4, 7, 9, 12, 14, 16],
  },
  {
    id: 'major',
    label: 'Major',
    mood: 'Happy',
    intervals: [0, 2, 4, 5, 7, 9, 11, 12],
  },
  {
    id: 'minor',
    label: 'Minor',
    mood: 'Epic',
    intervals: [0, 2, 3, 5, 7, 8, 10, 12],
  },
  {
    id: 'blues',
    label: 'Blues',
    mood: 'Groovy',
    intervals: [0, 3, 5, 6, 7, 10, 12, 15],
  },
];

/** 8 vibrant neon colors from top row (highest pitch) to bottom row (root note) */
export const ROW_COLORS: string[] = [
  '#00f5ff', // Row 0 (highest)
  '#38bdf8', // Row 1
  '#a855f7', // Row 2
  '#ff2bd6', // Row 3
  '#fb7185', // Row 4
  '#ff6b2b', // Row 5
  '#ffb800', // Row 6
  '#39ff14', // Row 7 (root)
];

export interface MelodyRowNote {
  rowIndex: number; // 0 = top (highest), 7 = bottom (root)
  midi: number;
  label: string;
  isRoot: boolean;
  color: string;
}

/**
 * Returns the 8 pitch rows (highest pitch at index 0, root note at index 7)
 * for the given rootNote (0-11), scale, and octave.
 */
export function getScaleRows(
  rootNote: number,
  scaleId: MusicalScaleId,
  octave: number
): MelodyRowNote[] {
  const scale = MUSICAL_SCALES.find((s) => s.id === scaleId) ?? MUSICAL_SCALES[0];
  const baseMidi = (octave + 1) * 12 + (rootNote % 12);
  const ascending = scale.intervals.map((semitones) => {
    const midi = Math.max(24, Math.min(108, baseMidi + semitones));
    const noteName = NOTE_NAMES[midi % 12];
    const noteOctave = Math.floor(midi / 12) - 1;
    const isRoot = semitones % 12 === 0;
    return { midi, label: `${noteName}${noteOctave}`, isRoot };
  });

  // Reverse so highest pitch is row 0 (like a real piano roll!)
  const descending = ascending.reverse();
  return descending.map((item, idx) => ({
    rowIndex: idx,
    midi: item.midi,
    label: item.label,
    isRoot: item.isRoot,
    color: ROW_COLORS[idx] ?? '#00f5ff',
  }));
}

export function createEmptyMelodyGrid(rows = 8, steps = 16): boolean[][] {
  return Array.from({ length: rows }, () => Array<boolean>(steps).fill(false));
}

function buildGrid(coords: Array<[number, number]>, rows = 8, steps = 16): boolean[][] {
  const g = createEmptyMelodyGrid(rows, steps);
  for (const [r, s] of coords) {
    if (r >= 0 && r < rows && s >= 0 && s < steps) {
      g[r][s] = true;
    }
  }
  return g;
}

export interface MelodyPreset {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  instrumentId: MelodyInstrumentId;
  rootNote: number;
  scale: MusicalScaleId;
  octave: number;
  noteHold: NoteHoldMode;
  grid: boolean[][];
}

export const MELODY_PRESETS: MelodyPreset[] = [
  {
    id: 'pop-piano',
    name: 'Pop Piano Chords',
    shortName: 'Piano',
    emoji: '🎹',
    instrumentId: 'grand-piano',
    rootNote: 0, // C
    scale: 'major',
    octave: 4,
    noteHold: 'normal',
    // Row 7=C4, 6=D4, 5=E4, 4=F4, 3=G4, 2=A4, 1=B4, 0=C5
    grid: buildGrid([
      // Beat 1: C major chord (C, E, G)
      [7, 0], [5, 0], [3, 0],
      [3, 3],
      // Beat 2: G major-ish bounce
      [5, 4], [3, 4], [0, 4],
      [2, 6],
      // Beat 3: F major chord (F, A, C5)
      [4, 8], [2, 8], [0, 8],
      [2, 11],
      // Beat 4: G + bright top melody
      [3, 12], [1, 12],
      [0, 14],
    ]),
  },
  {
    id: 'neon-arp',
    name: 'Neon Synth Arp',
    shortName: 'Arp',
    emoji: '⚡',
    instrumentId: 'neon-synth',
    rootNote: 9, // A
    scale: 'minor',
    octave: 4,
    noteHold: 'short',
    grid: buildGrid([
      [7, 0], [5, 1], [3, 2], [0, 3],
      [3, 4], [5, 5], [7, 6], [3, 7],
      [4, 8], [2, 9], [0, 10], [2, 11],
      [3, 12], [1, 13], [0, 14], [3, 15],
    ]),
  },
  {
    id: 'funky-bass',
    name: 'Funky Bassline',
    shortName: 'Bass',
    emoji: '🔊',
    instrumentId: 'sub-bass',
    rootNote: 0, // C
    scale: 'minor',
    octave: 2,
    noteHold: 'normal',
    grid: buildGrid([
      [7, 0], [7, 3], [5, 4], [3, 6],
      [7, 8], [4, 10], [3, 12], [1, 14], [0, 15],
    ]),
  },
  {
    id: 'lofi-rhodes',
    name: 'Lo-Fi E-Piano',
    shortName: 'Lo-Fi',
    emoji: '✨',
    instrumentId: 'electric-piano',
    rootNote: 5, // F
    scale: 'minor',
    octave: 4,
    noteHold: 'smooth',
    grid: buildGrid([
      [7, 0], [5, 0], [3, 0], [1, 0],
      [0, 3],
      [6, 6], [4, 6], [2, 6],
      [5, 10], [3, 10], [0, 10],
      [2, 14],
    ]),
  },
  {
    id: 'starlight-bells',
    name: 'Starlight Bells',
    shortName: 'Bells',
    emoji: '🔔',
    instrumentId: 'bell-chimes',
    rootNote: 0, // C
    scale: 'pentatonic',
    octave: 5,
    noteHold: 'normal',
    grid: buildGrid([
      [7, 0], [5, 2], [4, 4], [2, 6],
      [0, 8], [2, 10], [3, 12], [4, 14],
    ]),
  },
  {
    id: 'arcade-hero',
    name: 'Arcade Hero',
    shortName: '8-Bit',
    emoji: '👾',
    instrumentId: 'chiptune-8bit',
    rootNote: 0, // C
    scale: 'pentatonic',
    octave: 4,
    noteHold: 'short',
    grid: buildGrid([
      [7, 0], [5, 2], [4, 3], [2, 4], [4, 6],
      [0, 8], [1, 10], [2, 11], [4, 12], [2, 14], [0, 15],
    ]),
  },
];

/**
 * Generates a musical, scale-locked surprise pattern suited to the chosen instrument.
 */
export function generateSurpriseMelody(
  instrumentId: MelodyInstrumentId,
  steps = 16
): boolean[][] {
  const grid = createEmptyMelodyGrid(8, steps);

  if (instrumentId === 'sub-bass') {
    // Punchy root-anchored groove
    const grooveSteps = [0, 3, 4, 6, 8, 10, 12, 14, 15];
    const bassRows = [7, 7, 7, 5, 4, 3, 2, 0];
    grid[7][0] = true;
    for (const s of grooveSteps) {
      if (s === 0) continue;
      if (Math.random() < 0.62) {
        const row = bassRows[Math.floor(Math.random() * bassRows.length)];
        grid[row][s] = true;
      }
    }
    return grid;
  }

  if (instrumentId === 'grand-piano' || instrumentId === 'electric-piano' || instrumentId === 'dream-pad') {
    // Rhythmic chords + sparkling top notes
    const chordAnchors = [0, 4, 8, 12];
    const triads: number[][] = [
      [7, 5, 3],
      [5, 3, 1],
      [4, 2, 0],
      [6, 4, 2],
    ];
    for (const step of chordAnchors) {
      const triad = triads[Math.floor(Math.random() * triads.length)];
      const offset = step > 0 && Math.random() < 0.3 ? -1 : 0;
      const targetStep = Math.max(0, step + offset);
      for (const r of triad) {
        grid[r][targetStep] = true;
      }
      // Optional melodic grace note between chords
      if (step + 2 < steps && Math.random() < 0.55) {
        const topRow = Math.floor(Math.random() * 4);
        grid[topRow][step + 2] = true;
      }
    }
    return grid;
  }

  // Catchy melody / arpeggio walk for Synth, Guitar, Bells, 8-Bit
  let currentRow = 7;
  for (let s = 0; s < steps; s++) {
    const isStrongBeat = s % 4 === 0;
    const isEighth = s % 2 === 0;
    const chance = isStrongBeat ? 0.92 : isEighth ? 0.65 : 0.32;
    if (Math.random() < chance) {
      grid[currentRow][s] = true;
      const jump = Math.floor(Math.random() * 5) - 2; // -2 to +2 scale steps
      currentRow = Math.max(0, Math.min(7, currentRow + jump));
    }
  }
  return grid;
}

/**
 * Triggers a single instrument note at exact audio time `time` with duration `noteDuration`.
 * Works identically in live AudioContext (preview/click) and OfflineAudioContext (clip render).
 */
export function triggerMelodyNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrumentId: MelodyInstrumentId,
  midi: number,
  time: number,
  noteDuration: number,
  velocity = 0.85
) {
  const freq = midiToFrequency(midi);
  const safeDur = Math.max(0.06, noteDuration);

  switch (instrumentId) {
    case 'grand-piano': {
      // Rich acoustic-style piano: fundamental + 2nd & 3rd harmonics + bright hammer strike filter decay
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const brightCutoff = Math.min(9500, freq * 12);
      const warmCutoff = Math.min(3400, freq * 3.5);
      filter.frequency.setValueAtTime(brightCutoff, time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, warmCutoff), time + 0.16);
      filter.Q.value = 0.8;

      const amp = ctx.createGain();
      const peak = 0.34 * velocity;
      const decayTime = Math.max(0.35, safeDur * 1.4);
      const releaseTime = 0.24;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.006);
      amp.gain.exponentialRampToValueAtTime(peak * 0.42, time + 0.14);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.14), time + decayTime);
      amp.gain.setValueAtTime(Math.max(0.001, peak * 0.18), time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, time);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.42, time);
      g2.gain.exponentialRampToValueAtTime(0.08, time + 0.22);

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.setValueAtTime(freq, time);
      osc3.detune.value = 3;
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.18, time);
      g3.gain.exponentialRampToValueAtTime(0.01, time + 0.12);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);

      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.04;
      osc1.start(time);
      osc2.start(time);
      osc3.start(time);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);
      break;
    }

    case 'electric-piano': {
      // Warm Rhodes-style electric piano: mellow sine body + shimmering bell tine attack
      const amp = ctx.createGain();
      const peak = 0.3 * velocity;
      const releaseTime = 0.32;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.01);
      amp.gain.exponentialRampToValueAtTime(peak * 0.52, time + 0.2);
      amp.gain.setValueAtTime(Math.max(0.001, peak * 0.4), time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const body1 = ctx.createOscillator();
      body1.type = 'sine';
      body1.frequency.setValueAtTime(freq, time);

      const body2 = ctx.createOscillator();
      body2.type = 'triangle';
      body2.frequency.setValueAtTime(freq, time);
      body2.detune.value = 6;
      const body2Gain = ctx.createGain();
      body2Gain.gain.value = 0.28;

      // Bell tine overtone
      const tine = ctx.createOscillator();
      tine.type = 'sine';
      tine.frequency.setValueAtTime(freq * 4, time);
      const tineGain = ctx.createGain();
      tineGain.gain.setValueAtTime(0.22, time);
      tineGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

      body1.connect(amp);
      body2.connect(body2Gain);
      body2Gain.connect(amp);
      tine.connect(tineGain);
      tineGain.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.04;
      body1.start(time);
      body2.start(time);
      tine.start(time);
      body1.stop(stopAt);
      body2.stop(stopAt);
      tine.stop(time + 0.18);
      break;
    }

    case 'neon-synth': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(5200, time);
      filter.frequency.exponentialRampToValueAtTime(1900, time + Math.min(0.25, safeDur));
      filter.Q.value = 2.8;

      const amp = ctx.createGain();
      const peak = 0.24 * velocity;
      const releaseTime = 0.18;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.01);
      amp.gain.exponentialRampToValueAtTime(peak * 0.72, time + 0.12);
      amp.gain.setValueAtTime(peak * 0.65, time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);
      osc1.detune.value = -9;

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, time);
      osc2.detune.value = 9;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.04;
      osc1.start(time);
      osc2.start(time);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;
    }

    case 'sub-bass': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1150, time);
      filter.frequency.exponentialRampToValueAtTime(340, time + 0.16);
      filter.Q.value = 3.2;

      const amp = ctx.createGain();
      const peak = 0.36 * velocity;
      const releaseTime = 0.12;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.007);
      amp.gain.exponentialRampToValueAtTime(peak * 0.78, time + 0.12);
      amp.gain.setValueAtTime(peak * 0.72, time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(freq, time);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, time);
      const subGain = ctx.createGain();
      subGain.gain.value = 0.85;

      saw.connect(filter);
      sub.connect(subGain);
      subGain.connect(filter);
      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.04;
      saw.start(time);
      sub.start(time);
      saw.stop(stopAt);
      sub.stop(stopAt);
      break;
    }

    case 'pluck-guitar': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(7200, freq * 14), time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 2.2), time + 0.18);
      filter.Q.value = 2.0;

      const amp = ctx.createGain();
      const peak = 0.32 * velocity;
      const ringTime = Math.max(0.28, safeDur + 0.18);
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + ringTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, time);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.35, time);
      g2.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + ringTime + 0.04;
      osc1.start(time);
      osc2.start(time);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      break;
    }

    case 'bell-chimes': {
      const ringTime = Math.max(0.45, safeDur + 0.38);
      const amp = ctx.createGain();
      const peak = 0.28 * velocity;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + ringTime);

      const partials: Array<{ mult: number; level: number; decay: number }> = [
        { mult: 1, level: 1.0, decay: ringTime },
        { mult: 2.0, level: 0.45, decay: ringTime * 0.65 },
        { mult: 2.756, level: 0.22, decay: ringTime * 0.42 },
      ];

      amp.connect(destination);
      for (const p of partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * p.mult, time);
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(p.level, time);
        pg.gain.exponentialRampToValueAtTime(0.001, time + p.decay);
        osc.connect(pg);
        pg.connect(amp);
        osc.start(time);
        osc.stop(time + p.decay + 0.03);
      }
      break;
    }

    case 'dream-pad': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, time);
      filter.frequency.linearRampToValueAtTime(2400, time + Math.min(0.22, safeDur * 0.8));
      filter.Q.value = 1.0;

      const amp = ctx.createGain();
      const peak = 0.22 * velocity;
      const attack = Math.min(0.11, safeDur * 0.45);
      const releaseTime = 0.42;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + attack);
      amp.gain.setValueAtTime(peak * 0.85, time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const o1 = ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(freq, time);

      const o2 = ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(freq, time);
      o2.detune.value = -11;
      const g2 = ctx.createGain();
      g2.gain.value = 0.4;

      const o3 = ctx.createOscillator();
      o3.type = 'sawtooth';
      o3.frequency.setValueAtTime(freq, time);
      o3.detune.value = 11;
      const g3 = ctx.createGain();
      g3.gain.value = 0.4;

      o1.connect(filter);
      o2.connect(g2);
      g2.connect(filter);
      o3.connect(g3);
      g3.connect(filter);
      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.05;
      o1.start(time);
      o2.start(time);
      o3.start(time);
      o1.stop(stopAt);
      o2.stop(stopAt);
      o3.stop(stopAt);
      break;
    }

    case 'chiptune-8bit': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(5600, time);

      const amp = ctx.createGain();
      const peak = 0.2 * velocity;
      const releaseTime = 0.06;
      amp.gain.setValueAtTime(0.0001, time);
      amp.gain.linearRampToValueAtTime(peak, time + 0.004);
      amp.gain.exponentialRampToValueAtTime(peak * 0.65, time + 0.07);
      amp.gain.setValueAtTime(peak * 0.6, time + safeDur);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + safeDur + releaseTime);

      const o1 = ctx.createOscillator();
      o1.type = 'square';
      o1.frequency.setValueAtTime(freq, time);

      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.setValueAtTime(freq, time);
      o2.detune.value = 5;
      const g2 = ctx.createGain();
      g2.gain.value = 0.45;

      o1.connect(filter);
      o2.connect(g2);
      g2.connect(filter);
      filter.connect(amp);
      amp.connect(destination);

      const stopAt = time + safeDur + releaseTime + 0.03;
      o1.start(time);
      o2.start(time);
      o1.stop(stopAt);
      o2.stop(stopAt);
      break;
    }
  }
}

export function getNoteDurationForHold(stepDurationSec: number, hold: NoteHoldMode): number {
  switch (hold) {
    case 'short':
      return stepDurationSec * 0.72;
    case 'normal':
      return stepDurationSec * 1.45;
    case 'smooth':
      return stepDurationSec * 2.8;
  }
}

/**
 * Renders a 16-step (1-bar / 4-beat) melody pattern into a seamlessly loopable AudioBuffer.
 * Renders 2 back-to-back cycles and extracts the 2nd cycle so note release tails wrap naturally!
 */
export async function renderMelodyPatternToBuffer(
  pattern: MelodyPattern,
  bpm: number,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const stepDuration = 60 / bpm / 4; // 16th note
  const barDuration = stepDuration * pattern.steps;
  const barFrames = Math.ceil(barDuration * sampleRate);

  // Render 2 full cycles so release tails from late steps bleed seamlessly into step 0
  const offline = new OfflineAudioContext(2, barFrames * 2, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.connect(offline.destination);

  const rows = getScaleRows(pattern.rootNote, pattern.scale, pattern.octave);
  const noteDur = getNoteDurationForHold(stepDuration, pattern.noteHold);

  for (let cycle = 0; cycle < 2; cycle++) {
    const cycleOffset = cycle * barDuration;
    for (let step = 0; step < pattern.steps; step++) {
      // Count simultaneous notes in this step so chords stay balanced
      let activeInStep = 0;
      for (let r = 0; r < rows.length; r++) {
        if (pattern.grid[r]?.[step]) activeInStep++;
      }
      if (activeInStep === 0) continue;

      const chordScale = activeInStep > 1 ? 1 / Math.sqrt(activeInStep) : 1;
      const accent = step % 4 === 0 ? 1.0 : 0.88;
      const velocity = accent * chordScale;
      const hitTime = cycleOffset + step * stepDuration;

      for (let r = 0; r < rows.length; r++) {
        if (pattern.grid[r]?.[step]) {
          triggerMelodyNote(
            offline,
            comp,
            pattern.instrumentId,
            rows[r].midi,
            hitTime,
            noteDur,
            velocity
          );
        }
      }
    }
  }

  const twoCycleBuffer = await offline.startRendering();

  // Extract the 2nd bar (barFrames .. 2 * barFrames) for a click-free seamless loop
  const loopBuffer = new AudioBuffer({
    length: barFrames,
    numberOfChannels: 2,
    sampleRate,
  });

  for (let ch = 0; ch < 2; ch++) {
    const src = twoCycleBuffer.getChannelData(ch);
    const dst = loopBuffer.getChannelData(ch);
    dst.set(src.subarray(barFrames, barFrames * 2));
  }

  return loopBuffer;
}

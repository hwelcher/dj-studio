import type { TrackColor, TrackIcon } from '../types/studio';
import { triggerDrumSound } from './drumSynth';

export type LoopCategory = 'Beats' | 'Bass' | 'Melodies' | 'Chords' | 'DJ FX';

export interface LoopDefinition {
  id: string;
  name: string;
  category: LoopCategory;
  bars: number; // 1 bar = 4 beats, 2 bars = 8 beats
  emoji: string;
  color: TrackColor;
  trackIcon: TrackIcon;
  loopable: boolean;
  description: string;
  render: (ctx: OfflineAudioContext, destination: AudioNode, bpm: number) => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function playSynthNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  start: number,
  duration: number,
  options: {
    type?: OscillatorType;
    gain?: number;
    cutoff?: number;
    cutoffEnd?: number;
    detune?: number;
    attack?: number;
    release?: number;
  } = {}
) {
  const {
    type = 'sawtooth',
    gain = 0.25,
    cutoff = 2400,
    cutoffEnd = 600,
    detune = 0,
    attack = 0.01,
    release = 0.08,
  } = options;

  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(midiToFreq(midi), start);
  if (detune) osc.detune.value = detune;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoffEnd), start + duration);
  filter.Q.value = 2.2;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + attack);
  amp.gain.setValueAtTime(gain * 0.85, Math.max(start + attack, start + duration - release));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.02);

  osc.connect(filter);
  filter.connect(amp);
  amp.connect(dest);

  osc.start(start);
  osc.stop(start + duration + 0.03);
}

export const LOOP_LIBRARY: LoopDefinition[] = [
  // ================= BEATS =================
  {
    id: 'beat-cyber-4x4',
    name: 'Cyber Club Beat',
    category: 'Beats',
    bars: 2,
    emoji: '🪩',
    color: 'cyan',
    trackIcon: 'drums',
    loopable: true,
    description: 'Punchy dance kick, crisp claps & shiny hats',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      for (let i = 0; i < 32; i++) {
        const t = i * step;
        if (i % 4 === 0) triggerDrumSound(ctx, dest, 'kick', t, 1);
        if (i % 8 === 4) {
          triggerDrumSound(ctx, dest, 'snare', t, 0.85);
          triggerDrumSound(ctx, dest, 'clap', t, 0.9);
        }
        if (i % 4 === 2) triggerDrumSound(ctx, dest, 'openhat', t, 0.65);
        else if (i % 2 === 1) triggerDrumSound(ctx, dest, 'hihat', t, 0.45);
        if (i === 30 || i === 31) triggerDrumSound(ctx, dest, 'tom', t, 0.7);
      }
    },
  },
  {
    id: 'beat-boom-bap',
    name: 'Street Hip-Hop',
    category: 'Beats',
    bars: 2,
    emoji: '🧢',
    color: 'cyan',
    trackIcon: 'drums',
    loopable: true,
    description: 'Classic bouncy hip-hop groove',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const kicks = [0, 3, 7, 10, 16, 19, 23, 26, 29];
      const snares = [4, 12, 20, 28];
      for (let i = 0; i < 32; i++) {
        const t = i * step;
        if (kicks.includes(i)) triggerDrumSound(ctx, dest, 'kick', t, 0.95);
        if (snares.includes(i)) triggerDrumSound(ctx, dest, 'snare', t, 0.9);
        if (i % 2 === 0) triggerDrumSound(ctx, dest, 'hihat', t, i % 4 === 0 ? 0.65 : 0.45);
        if (i === 14 || i === 30) triggerDrumSound(ctx, dest, 'openhat', t, 0.55);
      }
    },
  },
  {
    id: 'beat-trap-fire',
    name: 'Turbo Trap Beat',
    category: 'Beats',
    bars: 2,
    emoji: '🔥',
    color: 'cyan',
    trackIcon: 'drums',
    loopable: true,
    description: 'Fast rolling hi-hats & booming 808 kicks',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const kicks = [0, 6, 10, 16, 22, 24, 27];
      const snares = [8, 24];
      for (let i = 0; i < 32; i++) {
        const t = i * step;
        if (kicks.includes(i)) triggerDrumSound(ctx, dest, 'kick', t, 1);
        if (snares.includes(i)) {
          triggerDrumSound(ctx, dest, 'clap', t, 0.95);
          triggerDrumSound(ctx, dest, 'snare', t, 0.7);
        }
        // Hi-hat rolls
        if (i % 2 === 0 || (i >= 12 && i <= 15) || (i >= 28 && i <= 31)) {
          triggerDrumSound(ctx, dest, 'hihat', t, 0.55);
        }
      }
    },
  },

  // ================= BASS =================
  {
    id: 'bass-neon-pulse',
    name: 'Neon Cyber Bass',
    category: 'Bass',
    bars: 2,
    emoji: '🎸',
    color: 'purple',
    trackIcon: 'bass',
    loopable: true,
    description: 'Driving synthwave octave bassline (A minor)',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      // A1=33, F1=29, C2=36, G1=31
      const roots = [33, 33, 29, 29, 36, 36, 31, 31];
      for (let i = 0; i < 32; i++) {
        const root = roots[Math.floor(i / 4)];
        const note = i % 2 === 0 ? root : root + 12;
        playSynthNote(ctx, dest, note, i * step, step * 0.82, {
          type: 'sawtooth',
          gain: 0.34,
          cutoff: 1350,
          cutoffEnd: 260,
        });
      }
    },
  },
  {
    id: 'bass-808-bounce',
    name: '808 Sub Bounce',
    category: 'Bass',
    bars: 2,
    emoji: '🔊',
    color: 'purple',
    trackIcon: 'bass',
    loopable: true,
    description: 'Deep rumbling sub bass groove',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const events: [number, number, number][] = [
        [0, 33, 6],
        [6, 33, 4],
        [10, 36, 6],
        [16, 29, 6],
        [22, 31, 4],
        [26, 33, 6],
      ];
      for (const [s, midi, len] of events) {
        playSynthNote(ctx, dest, midi, s * step, len * step * 0.92, {
          type: 'triangle',
          gain: 0.55,
          cutoff: 450,
          cutoffEnd: 160,
        });
        playSynthNote(ctx, dest, midi + 12, s * step, len * step * 0.5, {
          type: 'sine',
          gain: 0.18,
          cutoff: 600,
        });
      }
    },
  },
  {
    id: 'bass-funk-slap',
    name: 'Funky Disco Bass',
    category: 'Bass',
    bars: 2,
    emoji: '🕺',
    color: 'purple',
    trackIcon: 'bass',
    loopable: true,
    description: 'Bouncy funky bass groove',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const pattern: [number, number, number][] = [
        [0, 33, 2], [3, 45, 1], [4, 33, 2], [6, 36, 2], [8, 38, 2], [11, 40, 2], [14, 36, 2],
        [16, 33, 2], [19, 45, 1], [20, 33, 2], [22, 43, 2], [24, 40, 2], [27, 38, 2], [30, 36, 2],
      ];
      for (const [s, midi, len] of pattern) {
        playSynthNote(ctx, dest, midi, s * step, len * step * 0.85, {
          type: 'square',
          gain: 0.28,
          cutoff: 1800,
          cutoffEnd: 320,
        });
      }
    },
  },

  // ================= MELODIES =================
  {
    id: 'melody-starlight',
    name: 'Starlight Synth',
    category: 'Melodies',
    bars: 2,
    emoji: '🌟',
    color: 'magenta',
    trackIcon: 'synth',
    loopable: true,
    description: 'Catchy glowing synth lead in A minor',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const notes: [number, number, number][] = [
        [0, 69, 3], [3, 72, 3], [6, 76, 2], [8, 74, 4], [12, 72, 2], [14, 71, 2],
        [16, 69, 3], [19, 72, 3], [22, 79, 2], [24, 76, 4], [28, 74, 2], [30, 72, 2],
      ];
      for (const [s, midi, len] of notes) {
        playSynthNote(ctx, dest, midi, s * step, len * step * 0.9, {
          type: 'sawtooth',
          gain: 0.2,
          cutoff: 3800,
          cutoffEnd: 1100,
          detune: -6,
        });
        playSynthNote(ctx, dest, midi, s * step, len * step * 0.9, {
          type: 'sawtooth',
          gain: 0.2,
          cutoff: 3800,
          cutoffEnd: 1100,
          detune: 6,
        });
      }
    },
  },
  {
    id: 'melody-arcade',
    name: '8-Bit Arcade Hero',
    category: 'Melodies',
    bars: 2,
    emoji: '🕹️',
    color: 'lime',
    trackIcon: 'synth',
    loopable: true,
    description: 'Fast retro video-game chiptune arpeggio',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const arp = [
        69, 72, 76, 81, 76, 72, 69, 72,
        65, 69, 72, 77, 72, 69, 65, 69,
        60, 64, 67, 72, 67, 64, 60, 64,
        67, 71, 74, 79, 74, 71, 67, 71,
      ];
      for (let i = 0; i < arp.length; i++) {
        playSynthNote(ctx, dest, arp[i], i * step, step * 0.78, {
          type: 'square',
          gain: 0.19,
          cutoff: 4200,
          cutoffEnd: 1600,
        });
      }
    },
  },
  {
    id: 'melody-neon-pluck',
    name: 'Neon Dream Pluck',
    category: 'Melodies',
    bars: 2,
    emoji: '💎',
    color: 'magenta',
    trackIcon: 'synth',
    loopable: true,
    description: 'Sparkly electronic pluck melody',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const notes: [number, number][] = [
        [0, 76], [2, 72], [4, 69], [6, 72], [8, 74], [10, 72], [12, 71], [14, 67],
        [16, 76], [18, 72], [20, 79], [22, 76], [24, 74], [26, 76], [28, 72], [30, 69],
      ];
      for (const [s, midi] of notes) {
        playSynthNote(ctx, dest, midi, s * step, step * 1.6, {
          type: 'triangle',
          gain: 0.32,
          cutoff: 4800,
          cutoffEnd: 900,
          attack: 0.005,
        });
      }
    },
  },

  // ================= CHORDS =================
  {
    id: 'chords-sunset-pad',
    name: 'Space Synth Chords',
    category: 'Chords',
    bars: 2,
    emoji: '🌌',
    color: 'amber',
    trackIcon: 'synth',
    loopable: true,
    description: 'Lush glowing synthwave pad (Am - F - C - G)',
    render: (ctx, dest, bpm) => {
      const beat = 60 / bpm;
      const chords = [
        [57, 60, 64], // Am
        [53, 57, 60], // F
        [60, 64, 67], // C
        [55, 59, 62], // G
      ];
      chords.forEach((chord, idx) => {
        const t = idx * beat * 2;
        chord.forEach((midi) => {
          playSynthNote(ctx, dest, midi, t, beat * 1.92, {
            type: 'sawtooth',
            gain: 0.11,
            cutoff: 1900,
            cutoffEnd: 900,
            attack: 0.08,
            release: 0.25,
            detune: 5,
          });
          playSynthNote(ctx, dest, midi, t, beat * 1.92, {
            type: 'triangle',
            gain: 0.1,
            cutoff: 2200,
            attack: 0.08,
            detune: -5,
          });
        });
      });
    },
  },
  {
    id: 'chords-club-stabs',
    name: 'Club Piano Stabs',
    category: 'Chords',
    bars: 2,
    emoji: '🎹',
    color: 'amber',
    trackIcon: 'synth',
    loopable: true,
    description: 'Bouncy rhythmic house chords',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const hits: [number, number[]][] = [
        [0, [57, 60, 64, 67]],
        [3, [57, 60, 64, 67]],
        [6, [53, 57, 60, 64]],
        [10, [53, 57, 60, 64]],
        [16, [60, 64, 67, 71]],
        [19, [60, 64, 67, 71]],
        [22, [55, 59, 62, 67]],
        [26, [55, 59, 62, 67]],
        [30, [55, 59, 62, 67]],
      ];
      for (const [s, chord] of hits) {
        for (const midi of chord) {
          playSynthNote(ctx, dest, midi, s * step, step * 1.8, {
            type: 'triangle',
            gain: 0.13,
            cutoff: 3200,
            cutoffEnd: 1000,
          });
        }
      }
    },
  },

  // ================= DJ FX =================
  {
    id: 'fx-epic-riser',
    name: 'Epic Build Riser',
    category: 'DJ FX',
    bars: 2,
    emoji: '🚀',
    color: 'orange',
    trackIcon: 'fx',
    loopable: false,
    description: 'Sweeping jet-engine buildup before the drop!',
    render: (ctx, dest, bpm) => {
      const dur = (60 / bpm) * 8;
      // Filtered white noise sweep
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(180, 0);
      filter.frequency.exponentialRampToValueAtTime(6500, dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.02, 0);
      g.gain.exponentialRampToValueAtTime(0.55, dur * 0.94);
      g.gain.linearRampToValueAtTime(0.001, dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start(0);
      src.stop(dur);

      // Rising pitch synth whine
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, 0);
      osc.frequency.exponentialRampToValueAtTime(1200, dur);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.01, 0);
      og.gain.linearRampToValueAtTime(0.24, dur * 0.92);
      og.gain.linearRampToValueAtTime(0.001, dur);

      osc.connect(og);
      og.connect(dest);
      osc.start(0);
      osc.stop(dur);
    },
  },
  {
    id: 'fx-airhorn',
    name: 'DJ Airhorn',
    category: 'DJ FX',
    bars: 1,
    emoji: '📯',
    color: 'orange',
    trackIcon: 'fx',
    loopable: false,
    description: 'Classic DJ hype airhorn blast!',
    render: (ctx, dest, bpm) => {
      const beat = 60 / bpm;
      const blasts: [number, number][] = [
        [0, beat * 0.35],
        [beat * 0.45, beat * 0.35],
        [beat * 0.95, beat * 1.8],
      ];
      const freqs = [415, 495, 622, 830];
      for (const [start, dur] of blasts) {
        for (const f of freqs) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f * 0.96, start);
          osc.frequency.linearRampToValueAtTime(f, start + 0.04);

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400;
          bp.Q.value = 0.8;

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, start);
          g.gain.linearRampToValueAtTime(0.14, start + 0.02);
          g.gain.setValueAtTime(0.12, start + dur * 0.75);
          g.gain.exponentialRampToValueAtTime(0.001, start + dur);

          osc.connect(bp);
          bp.connect(g);
          g.connect(dest);
          osc.start(start);
          osc.stop(start + dur + 0.02);
        }
      }
    },
  },
  {
    id: 'fx-bass-drop',
    name: 'Mega Bass Drop',
    category: 'DJ FX',
    bars: 1,
    emoji: '💣',
    color: 'orange',
    trackIcon: 'fx',
    loopable: false,
    description: 'Huge sub-boom impact for track drops',
    render: (ctx, dest, bpm) => {
      const dur = Math.min(2.5, (60 / bpm) * 4);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, 0);
      osc.frequency.exponentialRampToValueAtTime(32, dur * 0.85);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.95, 0);
      g.gain.exponentialRampToValueAtTime(0.001, dur);

      osc.connect(g);
      g.connect(dest);
      osc.start(0);
      osc.stop(dur);

      // Crash sparkle on impact
      const len = Math.floor(ctx.sampleRate * dur * 0.7);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.35, 0);
      ng.gain.exponentialRampToValueAtTime(0.001, dur * 0.65);

      src.connect(hp);
      hp.connect(ng);
      ng.connect(dest);
      src.start(0);
      src.stop(dur * 0.7);
    },
  },
  {
    id: 'fx-laser-zaps',
    name: 'Sci-Fi Laser Zaps',
    category: 'DJ FX',
    bars: 1,
    emoji: '🛸',
    color: 'orange',
    trackIcon: 'fx',
    loopable: false,
    description: 'Pew-pew-pew neon cyber lasers!',
    render: (ctx, dest, bpm) => {
      const step = 60 / bpm / 4;
      const times = [0, 3, 6, 10];
      times.forEach((s, idx) => {
        const t = s * step;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(2200 - idx * 200, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.22);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.38, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    },
  },
];

export const LOOP_CATEGORIES: LoopCategory[] = ['Beats', 'Bass', 'Melodies', 'Chords', 'DJ FX'];

export async function renderLoopToBuffer(
  loop: LoopDefinition,
  bpm: number,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const durationSeconds = (loop.bars * 4 * 60) / bpm;
  const totalFrames = Math.ceil(durationSeconds * sampleRate);
  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -8;
  comp.ratio.value = 4;
  comp.connect(offline.destination);

  const master = offline.createGain();
  master.gain.value = 0.85;
  master.connect(comp);

  loop.render(offline, master, bpm);
  return await offline.startRendering();
}

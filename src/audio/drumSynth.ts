import type { DrumInstrumentId, DrumPattern } from '../types/studio';

export interface DrumInstrumentMeta {
  id: DrumInstrumentId;
  label: string;
  shortLabel: string;
  color: string;
  activeBg: string;
  emoji: string;
}

export const DRUM_INSTRUMENTS: DrumInstrumentMeta[] = [
  { id: 'kick', label: 'Mega Kick', shortLabel: 'KICK', color: '#00f5ff', activeBg: 'bg-cyan-400', emoji: '💥' },
  { id: 'snare', label: 'Snare Snap', shortLabel: 'SNARE', color: '#ff2bd6', activeBg: 'bg-fuchsia-500', emoji: '🥁' },
  { id: 'clap', label: 'Club Clap', shortLabel: 'CLAP', color: '#a855f7', activeBg: 'bg-purple-500', emoji: '👏' },
  { id: 'hihat', label: 'Hi-Hat Tick', shortLabel: 'HAT', color: '#39ff14', activeBg: 'bg-lime-400', emoji: '✨' },
  { id: 'openhat', label: 'Open Hat', shortLabel: 'OPEN', color: '#ffb800', activeBg: 'bg-amber-400', emoji: '⚡' },
  { id: 'tom', label: 'Bass Tom', shortLabel: 'TOM', color: '#ff6b2b', activeBg: 'bg-orange-500', emoji: '🔊' },
  { id: 'zap', label: 'Laser Zap', shortLabel: 'ZAP', color: '#38bdf8', activeBg: 'bg-sky-400', emoji: '🛸' },
];

export function createEmptyDrumGrid(steps = 16): Record<DrumInstrumentId, boolean[]> {
  return {
    kick: Array(steps).fill(false),
    snare: Array(steps).fill(false),
    clap: Array(steps).fill(false),
    hihat: Array(steps).fill(false),
    openhat: Array(steps).fill(false),
    tom: Array(steps).fill(false),
    zap: Array(steps).fill(false),
  };
}

function fromSteps(indices: number[], steps = 16): boolean[] {
  const arr = Array(steps).fill(false);
  for (const idx of indices) {
    if (idx >= 0 && idx < steps) arr[idx] = true;
  }
  return arr;
}

export interface DrumPreset {
  id: string;
  name: string;
  tagline: string;
  emoji: string;
  recommendedBpm: number;
  grid: Record<DrumInstrumentId, boolean[]>;
}

export const DRUM_PRESETS: DrumPreset[] = [
  {
    id: 'hiphop',
    name: 'Hip-Hop Bounce',
    tagline: 'Head-nodding boom-bap groove',
    emoji: '🎧',
    recommendedBpm: 96,
    grid: {
      kick: fromSteps([0, 3, 7, 10]),
      snare: fromSteps([4, 12]),
      clap: fromSteps([12]),
      hihat: fromSteps([0, 2, 4, 6, 8, 10, 12, 14]),
      openhat: fromSteps([14]),
      tom: fromSteps([15]),
      zap: fromSteps([]),
    },
  },
  {
    id: 'edm',
    name: 'EDM Neon Drop',
    tagline: '4-on-the-floor festival banger',
    emoji: '🚀',
    recommendedBpm: 126,
    grid: {
      kick: fromSteps([0, 4, 8, 12]),
      snare: fromSteps([4, 12]),
      clap: fromSteps([4, 12]),
      hihat: fromSteps([2, 6, 10, 14]),
      openhat: fromSteps([2, 10]),
      tom: fromSteps([14, 15]),
      zap: fromSteps([0, 14]),
    },
  },
  {
    id: 'trap',
    name: 'Trap Hi-Hat Roll',
    tagline: 'Heavy 808 kicks & crispy hats',
    emoji: '🔥',
    recommendedBpm: 132,
    grid: {
      kick: fromSteps([0, 6, 10]),
      snare: fromSteps([8]),
      clap: fromSteps([8]),
      hihat: fromSteps([0, 2, 3, 4, 6, 8, 10, 11, 12, 13, 14, 15]),
      openhat: fromSteps([4]),
      tom: fromSteps([14]),
      zap: fromSteps([15]),
    },
  },
  {
    id: 'rock',
    name: 'Rock Anthem',
    tagline: 'Big stadium beat',
    emoji: '🎸',
    recommendedBpm: 118,
    grid: {
      kick: fromSteps([0, 2, 8, 10]),
      snare: fromSteps([4, 12]),
      clap: fromSteps([]),
      hihat: fromSteps([0, 2, 4, 6, 8, 10, 12, 14]),
      openhat: fromSteps([6, 14]),
      tom: fromSteps([13, 14, 15]),
      zap: fromSteps([]),
    },
  },
  {
    id: 'cyber',
    name: 'Cyber Arcade',
    tagline: 'Retro video game electro beat',
    emoji: '👾',
    recommendedBpm: 122,
    grid: {
      kick: fromSteps([0, 4, 8, 11, 12]),
      snare: fromSteps([4, 12]),
      clap: fromSteps([4, 12, 15]),
      hihat: fromSteps([1, 3, 5, 7, 9, 11, 13, 15]),
      openhat: fromSteps([6]),
      tom: fromSteps([9]),
      zap: fromSteps([2, 10, 14]),
    },
  },
];

let cachedNoiseMap = new WeakMap<BaseAudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = cachedNoiseMap.get(ctx);
  if (existing) return existing;
  const length = Math.floor(ctx.sampleRate * 0.6);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseMap.set(ctx, buf);
  return buf;
}

/**
 * Triggers a single synthesized drum hit at exact audio time `time`.
 * Works identically in live AudioContext (preview) and OfflineAudioContext (clip render).
 */
export function triggerDrumSound(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrument: DrumInstrumentId,
  time: number,
  velocity = 0.9
) {
  switch (instrument) {
    case 'kick': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      osc.frequency.exponentialRampToValueAtTime(34, time + 0.28);

      gain.gain.setValueAtTime(1.1 * velocity, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);

      // Subtle punch click
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1100, time);
      click.frequency.exponentialRampToValueAtTime(120, time + 0.02);
      clickGain.gain.setValueAtTime(0.4 * velocity, time);
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);

      osc.connect(gain);
      gain.connect(destination);
      click.connect(clickGain);
      clickGain.connect(destination);

      osc.start(time);
      osc.stop(time + 0.34);
      click.start(time);
      click.stop(time + 0.03);
      break;
    }

    case 'snare': {
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.65 * velocity, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

      noise.connect(hp);
      hp.connect(noiseGain);
      noiseGain.connect(destination);

      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(220, time);
      body.frequency.exponentialRampToValueAtTime(125, time + 0.08);
      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.55 * velocity, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

      body.connect(bodyGain);
      bodyGain.connect(destination);

      noise.start(time);
      noise.stop(time + 0.2);
      body.start(time);
      body.stop(time + 0.14);
      break;
    }

    case 'clap': {
      const delays = [0, 0.011, 0.022, 0.034];
      delays.forEach((d, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400;
        bp.Q.value = 1.4;

        const g = ctx.createGain();
        const peak = (idx === delays.length - 1 ? 0.55 : 0.35) * velocity;
        g.gain.setValueAtTime(peak, time + d);
        g.gain.exponentialRampToValueAtTime(0.001, time + d + (idx === delays.length - 1 ? 0.17 : 0.03));

        src.connect(bp);
        bp.connect(g);
        g.connect(destination);
        src.start(time + d);
        src.stop(time + d + 0.19);
      });
      break;
    }

    case 'hihat': {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35 * velocity, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

      src.connect(hp);
      hp.connect(g);
      g.connect(destination);
      src.start(time);
      src.stop(time + 0.065);
      break;
    }

    case 'openhat': {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6400;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36 * velocity, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.26);

      src.connect(hp);
      hp.connect(g);
      g.connect(destination);
      src.start(time);
      src.stop(time + 0.28);
      break;
    }

    case 'tom': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(72, time + 0.19);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.75 * velocity, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

      osc.connect(g);
      g.connect(destination);
      osc.start(time);
      osc.stop(time + 0.24);
      break;
    }

    case 'zap': {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1450, time);
      osc.frequency.exponentialRampToValueAtTime(140, time + 0.14);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 2.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45 * velocity, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

      osc.connect(bp);
      bp.connect(g);
      g.connect(destination);
      osc.start(time);
      osc.stop(time + 0.18);
      break;
    }
  }
}

/**
 * Renders a 16-step (1-bar / 4-beat) drum pattern to a crisp, seamlessly loopable AudioBuffer.
 */
export async function renderDrumPatternToBuffer(
  pattern: DrumPattern,
  bpm: number,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const stepDuration = 60 / bpm / 4; // 16th note
  const totalDuration = stepDuration * pattern.steps;
  const totalFrames = Math.ceil(totalDuration * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.85;
  master.connect(offline.destination);

  for (const inst of DRUM_INSTRUMENTS) {
    const row = pattern.grid[inst.id];
    if (!row) continue;
    for (let step = 0; step < pattern.steps; step++) {
      if (row[step]) {
        const hitTime = step * stepDuration;
        // Slight groove accent on downbeats
        const vel = step % 4 === 0 ? 1.0 : 0.86;
        triggerDrumSound(offline, master, inst.id, hitTime, vel);
      }
    }
  }

  return await offline.startRendering();
}

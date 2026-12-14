export type SynthPresetId =
  | 'neon-lead'
  | 'super-bass'
  | 'space-pad'
  | 'arcade-8bit'
  | 'laser-pluck'
  | 'cyber-keys';

export interface SynthPreset {
  id: SynthPresetId;
  name: string;
  emoji: string;
  color: string;
  oscType: OscillatorType;
  osc2Type?: OscillatorType;
  osc2Detune?: number;
  osc2Octave?: number; // -1, 0, +1
  cutoff: number;
  resonance: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  gain: number;
}

export const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: 'neon-lead',
    name: 'Neon Lead',
    emoji: '⚡',
    color: '#00f5ff',
    oscType: 'sawtooth',
    osc2Type: 'sawtooth',
    osc2Detune: 10,
    cutoff: 3800,
    resonance: 2.5,
    attack: 0.012,
    decay: 0.14,
    sustain: 0.72,
    release: 0.22,
    gain: 0.24,
  },
  {
    id: 'super-bass',
    name: 'Super Bass',
    emoji: '🔊',
    color: '#a855f7',
    oscType: 'sawtooth',
    osc2Type: 'sine',
    osc2Octave: -1,
    cutoff: 880,
    resonance: 3.5,
    attack: 0.008,
    decay: 0.18,
    sustain: 0.8,
    release: 0.16,
    gain: 0.32,
  },
  {
    id: 'space-pad',
    name: 'Space Pad',
    emoji: '🌌',
    color: '#ff2bd6',
    oscType: 'triangle',
    osc2Type: 'sawtooth',
    osc2Detune: -8,
    cutoff: 1900,
    resonance: 1.2,
    attack: 0.18,
    decay: 0.3,
    sustain: 0.75,
    release: 0.55,
    gain: 0.22,
  },
  {
    id: 'arcade-8bit',
    name: '8-Bit Arcade',
    emoji: '👾',
    color: '#39ff14',
    oscType: 'square',
    osc2Type: 'square',
    osc2Detune: 4,
    cutoff: 4800,
    resonance: 1.0,
    attack: 0.005,
    decay: 0.1,
    sustain: 0.6,
    release: 0.08,
    gain: 0.2,
  },
  {
    id: 'laser-pluck',
    name: 'Laser Pluck',
    emoji: '💎',
    color: '#ffb800',
    oscType: 'sawtooth',
    osc2Type: 'triangle',
    osc2Octave: 1,
    cutoff: 5200,
    resonance: 4.5,
    attack: 0.004,
    decay: 0.22,
    sustain: 0.12,
    release: 0.18,
    gain: 0.26,
  },
  {
    id: 'cyber-keys',
    name: 'Cyber Keys',
    emoji: '🎹',
    color: '#38bdf8',
    oscType: 'triangle',
    osc2Type: 'sine',
    osc2Octave: 1,
    cutoff: 3200,
    resonance: 1.0,
    attack: 0.008,
    decay: 0.25,
    sustain: 0.45,
    release: 0.3,
    gain: 0.28,
  },
];

export interface RecordedSynthNote {
  midi: number;
  startSec: number;
  endSec: number;
  presetId: SynthPresetId;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ActiveVoice {
  stop: () => void;
}

/**
 * Polyphonic live synthesizer with instant response and crisp offline rendering for recordings.
 */
export class LiveSynth {
  private activeVoices = new Map<number, ActiveVoice>();

  playNote(
    ctx: AudioContext,
    destination: AudioNode,
    midi: number,
    presetId: SynthPresetId
  ) {
    // Stop existing voice on same note
    this.stopNote(midi);

    const preset = SYNTH_PRESETS.find((p) => p.id === presetId) ?? SYNTH_PRESETS[0];
    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.cutoff, now);
    filter.Q.value = preset.resonance;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(preset.gain, now + preset.attack);
    amp.gain.exponentialRampToValueAtTime(
      Math.max(0.001, preset.gain * preset.sustain),
      now + preset.attack + preset.decay
    );

    const osc1 = ctx.createOscillator();
    osc1.type = preset.oscType;
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(filter);

    let osc2: OscillatorNode | null = null;
    if (preset.osc2Type) {
      osc2 = ctx.createOscillator();
      osc2.type = preset.osc2Type;
      const mult = preset.osc2Octave ? Math.pow(2, preset.osc2Octave) : 1;
      osc2.frequency.setValueAtTime(freq * mult, now);
      if (preset.osc2Detune) osc2.detune.value = preset.osc2Detune;
      const g2 = ctx.createGain();
      g2.gain.value = 0.65;
      osc2.connect(g2);
      g2.connect(filter);
    }

    filter.connect(amp);
    amp.connect(destination);

    osc1.start(now);
    osc2?.start(now);

    const voice: ActiveVoice = {
      stop: () => {
        const stopAt = ctx.currentTime;
        try {
          amp.gain.cancelScheduledValues(stopAt);
          amp.gain.setValueAtTime(Math.max(0.0001, amp.gain.value), stopAt);
          amp.gain.exponentialRampToValueAtTime(0.0001, stopAt + preset.release);
          osc1.stop(stopAt + preset.release + 0.03);
          osc2?.stop(stopAt + preset.release + 0.03);
        } catch {
          // ignore
        }
      },
    };

    this.activeVoices.set(midi, voice);
  }

  stopNote(midi: number) {
    const voice = this.activeVoices.get(midi);
    if (voice) {
      voice.stop();
      this.activeVoices.delete(midi);
    }
  }

  stopAll() {
    for (const midi of Array.from(this.activeVoices.keys())) {
      this.stopNote(midi);
    }
  }
}

/**
 * Renders recorded live synth notes into a studio-quality stereo AudioBuffer.
 */
export async function renderSynthNotesToBuffer(
  notes: RecordedSynthNote[],
  totalDurationSec: number,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const safeDuration = Math.max(0.5, totalDurationSec + 0.35);
  const frames = Math.ceil(safeDuration * sampleRate);
  const offline = new OfflineAudioContext(2, frames, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 4;
  comp.connect(offline.destination);

  for (const note of notes) {
    const preset = SYNTH_PRESETS.find((p) => p.id === note.presetId) ?? SYNTH_PRESETS[0];
    const start = Math.max(0, note.startSec);
    const end = Math.max(start + 0.06, note.endSec);
    const freq = midiToFrequency(note.midi);

    const filter = offline.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.cutoff, start);
    filter.Q.value = preset.resonance;

    const amp = offline.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(preset.gain, start + preset.attack);
    const sustainLevel = Math.max(0.001, preset.gain * preset.sustain);
    amp.gain.exponentialRampToValueAtTime(sustainLevel, start + preset.attack + preset.decay);
    amp.gain.setValueAtTime(sustainLevel, Math.max(start + preset.attack + 0.01, end));
    amp.gain.exponentialRampToValueAtTime(0.0001, end + preset.release);

    const osc1 = offline.createOscillator();
    osc1.type = preset.oscType;
    osc1.frequency.setValueAtTime(freq, start);
    osc1.connect(filter);

    let osc2: OscillatorNode | null = null;
    if (preset.osc2Type) {
      osc2 = offline.createOscillator();
      osc2.type = preset.osc2Type;
      const mult = preset.osc2Octave ? Math.pow(2, preset.osc2Octave) : 1;
      osc2.frequency.setValueAtTime(freq * mult, start);
      if (preset.osc2Detune) osc2.detune.value = preset.osc2Detune;
      const g2 = offline.createGain();
      g2.gain.value = 0.65;
      osc2.connect(g2);
      g2.connect(filter);
    }

    filter.connect(amp);
    amp.connect(comp);

    osc1.start(start);
    osc1.stop(end + preset.release + 0.04);
    if (osc2) {
      osc2.start(start);
      osc2.stop(end + preset.release + 0.04);
    }
  }

  return await offline.startRendering();
}

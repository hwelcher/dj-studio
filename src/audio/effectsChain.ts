import type { TrackEffects, VoiceFxPreset } from '../types/studio';

const reverbCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/**
 * Procedurally creates a lush stereo convolution impulse response for Cyber Reverb.
 * Cached per BaseAudioContext so both live playback and offline MP3 export stay fast.
 */
function getReverbImpulse(ctx: BaseAudioContext): AudioBuffer {
  const existing = reverbCache.get(ctx);
  if (existing) return existing;

  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 2.1);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Smooth exponential decay with early pre-delay clarity
      const env = Math.pow(1 - t, 2.7);
      const noise = Math.random() * 2 - 1;
      // Warm gentle low-pass smoothing
      lp = lp * 0.45 + noise * 0.55;
      data[i] = lp * env * 0.65;
    }
  }

  reverbCache.set(ctx, impulse);
  return impulse;
}

function makeBitcrushCurve(steps = 10): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Quantize + mild overdrive for cool robot grit
    curve[i] = Math.round(x * steps) / steps;
  }
  return curve;
}

export function getPlaybackRateForVoiceFx(voiceFx: VoiceFxPreset): number {
  switch (voiceFx) {
    case 'chipmunk':
      return 1.42;
    case 'monster':
      return 0.72;
    default:
      return 1.0;
  }
}

export interface TrackAudioChain {
  input: GainNode;
  outputGain: GainNode;
  panner: StereoPannerNode;
  cleanup: () => void;
}

/**
 * Builds a complete track channel strip + fun kid-friendly FX chain.
 * Works identically on live AudioContext and OfflineAudioContext (MP3 export).
 */
export function buildTrackEffectsChain(
  ctx: BaseAudioContext,
  destination: AudioNode,
  effects: TrackEffects,
  bpm: number,
  volume: number,
  pan: number,
  startTimeForModulators = 0
): TrackAudioChain {
  const input = ctx.createGain();
  const stoppableNodes: AudioScheduledSourceNode[] = [];

  let current: AudioNode = input;

  // 1. Voice / Fun FX (Robot ring-mod + crush, Alien tremolo, Monster warmth)
  if (effects.voiceFx === 'robot') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeBitcrushCurve(8);
    shaper.oversample = '2x';

    // Ring modulation carrier (65Hz square-ish sine)
    const modGain = ctx.createGain();
    modGain.gain.value = 0.55;

    const carrier = ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.value = 62;
    const carrierDepth = ctx.createGain();
    carrierDepth.gain.value = 0.45;
    carrier.connect(carrierDepth);
    carrierDepth.connect(modGain.gain);
    carrier.start(startTimeForModulators);
    stoppableNodes.push(carrier);

    const metallic = ctx.createBiquadFilter();
    metallic.type = 'peaking';
    metallic.frequency.value = 1600;
    metallic.Q.value = 3.5;
    metallic.gain.value = 6;

    current.connect(shaper);
    shaper.connect(modGain);
    modGain.connect(metallic);
    current = metallic;
  } else if (effects.voiceFx === 'alien') {
    const tremoloGain = ctx.createGain();
    tremoloGain.gain.value = 0.65;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 11.5;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.35;
    lfo.connect(lfoDepth);
    lfoDepth.connect(tremoloGain.gain);
    lfo.start(startTimeForModulators);
    stoppableNodes.push(lfo);

    const sweep = ctx.createBiquadFilter();
    sweep.type = 'bandpass';
    sweep.frequency.value = 1100;
    sweep.Q.value = 2.2;

    const sweepLfo = ctx.createOscillator();
    sweepLfo.type = 'triangle';
    sweepLfo.frequency.value = 2.4;
    const sweepDepth = ctx.createGain();
    sweepDepth.gain.value = 700;
    sweepLfo.connect(sweepDepth);
    sweepDepth.connect(sweep.frequency);
    sweepLfo.start(startTimeForModulators);
    stoppableNodes.push(sweepLfo);

    // Parallel dry blend so alien FX remains intelligible and fun
    const blend = ctx.createGain();
    const dryKeep = ctx.createGain();
    dryKeep.gain.value = 0.35;
    const wetKeep = ctx.createGain();
    wetKeep.gain.value = 0.9;

    current.connect(dryKeep);
    dryKeep.connect(blend);

    current.connect(tremoloGain);
    tremoloGain.connect(sweep);
    sweep.connect(wetKeep);
    wetKeep.connect(blend);

    current = blend;
  } else if (effects.voiceFx === 'monster') {
    const growl = ctx.createBiquadFilter();
    growl.type = 'lowshelf';
    growl.frequency.value = 180;
    growl.gain.value = 7;
    current.connect(growl);
    current = growl;
  }

  // 2. Bass Boost
  if (effects.bassBoost > 0.01) {
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowshelf';
    bassFilter.frequency.value = 115;
    bassFilter.gain.value = effects.bassBoost * 12;
    current.connect(bassFilter);
    current = bassFilter;
  }

  // 3. Kid-friendly Filter Mode
  if (effects.filter !== 'none') {
    const filter = ctx.createBiquadFilter();
    switch (effects.filter) {
      case 'underwater':
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        filter.Q.value = 2.2;
        break;
      case 'radio':
        filter.type = 'bandpass';
        filter.frequency.value = 1350;
        filter.Q.value = 1.6;
        break;
      case 'bright':
        filter.type = 'highshelf';
        filter.frequency.value = 2800;
        filter.gain.value = 9;
        break;
      case 'telephone':
        filter.type = 'bandpass';
        filter.frequency.value = 1850;
        filter.Q.value = 3.2;
        break;
    }
    current.connect(filter);
    current = filter;
  }

  // 4. Space Echo (BPM-synced 3/4-beat dotted eighth / half-beat delay)
  if (effects.echo > 0.01) {
    const echoMix = ctx.createGain();
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    const delayTime = Math.min(0.95, Math.max(0.12, (60 / bpm) * 0.75));
    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = delayTime;

    const feedback = ctx.createGain();
    feedback.gain.value = Math.min(0.62, 0.22 + effects.echo * 0.4);

    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 3200;

    const wetGain = ctx.createGain();
    wetGain.gain.value = effects.echo * 0.65;

    current.connect(dryGain);
    dryGain.connect(echoMix);

    current.connect(delay);
    delay.connect(echoTone);
    echoTone.connect(feedback);
    feedback.connect(delay);
    echoTone.connect(wetGain);
    wetGain.connect(echoMix);

    current = echoMix;
  }

  // 5. Cyber Reverb (Concert Hall / Space Cave)
  if (effects.reverb > 0.01) {
    const reverbMix = ctx.createGain();
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1 - effects.reverb * 0.22;

    const convolver = ctx.createConvolver();
    convolver.buffer = getReverbImpulse(ctx);

    const wetGain = ctx.createGain();
    wetGain.gain.value = effects.reverb * 0.85;

    current.connect(dryGain);
    dryGain.connect(reverbMix);

    current.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(reverbMix);

    current = reverbMix;
  }

  // 6. Track Pan & Volume
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));

  const outputGain = ctx.createGain();
  outputGain.gain.value = Math.max(0, volume);

  current.connect(panner);
  panner.connect(outputGain);
  outputGain.connect(destination);

  return {
    input,
    outputGain,
    panner,
    cleanup: () => {
      for (const node of stoppableNodes) {
        try {
          node.stop();
          node.disconnect();
        } catch {
          // ignore already stopped
        }
      }
      try {
        input.disconnect();
        outputGain.disconnect();
        panner.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Shared fade-in / fade-out math & Web Audio gain envelope scheduling
 * used by live playback (audioEngine), offline export (mp3Exporter),
 * and visual waveform rendering (ClipBlock).
 */

export interface NormalizedFades {
  fadeIn: number;
  fadeOut: number;
}

/**
 * Clamps and normalizes fade-in and fade-out durations (in beats or seconds)
 * so both are non-negative and their sum never exceeds `totalDuration`.
 */
export function normalizeFades(
  totalDuration: number,
  fadeIn: number | undefined,
  fadeOut: number | undefined
): NormalizedFades {
  const dur = Math.max(0, totalDuration);
  let fi = Math.max(0, fadeIn ?? 0);
  let fo = Math.max(0, fadeOut ?? 0);

  if (dur <= 0) return { fadeIn: 0, fadeOut: 0 };

  const sum = fi + fo;
  if (sum > dur && sum > 0) {
    const scale = dur / sum;
    fi *= scale;
    fo *= scale;
  }

  return {
    fadeIn: fi > 0.001 ? fi : 0,
    fadeOut: fo > 0.001 ? fo : 0,
  };
}

/**
 * Clamps fade values when a user edits one side specifically, pushing the
 * opposite fade back if their sum would exceed `durationBeats`.
 */
export function clampClipFadePair(
  durationBeats: number,
  fadeInBeats: number,
  fadeOutBeats: number,
  priority: 'in' | 'out' | 'both' = 'both'
): { fadeInBeats: number; fadeOutBeats: number } {
  const dur = Math.max(0, durationBeats);
  let fi = Math.max(0, Math.min(dur, fadeInBeats));
  let fo = Math.max(0, Math.min(dur, fadeOutBeats));

  if (fi + fo > dur) {
    if (priority === 'in') {
      fo = Math.max(0, dur - fi);
    } else if (priority === 'out') {
      fi = Math.max(0, dur - fo);
    } else {
      const scale = dur / (fi + fo);
      fi *= scale;
      fo *= scale;
    }
  }

  // Round to 3 decimal places to avoid floating-point drift
  return {
    fadeInBeats: fi < 0.01 ? 0 : Math.round(fi * 1000) / 1000,
    fadeOutBeats: fo < 0.01 ? 0 : Math.round(fo * 1000) / 1000,
  };
}

/**
 * Smooth raised-cosine S-curve (0 -> 1 for u in [0, 1]) for click-free,
 * musical audio fades.
 */
export function fadeCurveValue(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

/**
 * Evaluates the normalized fade multiplier in [0, 1] at position `t`
 * inside a clip of length `totalDuration` (all in the same unit: beats, seconds, or pixels).
 */
export function evaluateFadeEnvelope(
  t: number,
  totalDuration: number,
  fadeIn: number | undefined,
  fadeOut: number | undefined
): number {
  if (totalDuration <= 0) return 1;
  const { fadeIn: fi, fadeOut: fo } = normalizeFades(totalDuration, fadeIn, fadeOut);
  let env = 1;
  if (fi > 0 && t < fi) {
    env *= fadeCurveValue(t / fi);
  }
  const fadeOutStart = totalDuration - fo;
  if (fo > 0 && t > fadeOutStart) {
    env *= fadeCurveValue((totalDuration - t) / fo);
  }
  return env;
}

const CURVE_SEGMENTS = 16;

/**
 * Schedules a smooth fade-in / fade-out automation on a clip's GainNode.
 * Handles both full playback from the clip start and mid-clip seeking / loop truncation.
 */
export function scheduleClipFadeGain(
  gainParam: AudioParam,
  baseGain: number,
  whenSec: number,
  clipOffsetStartSec: number,
  playDurSec: number,
  fullClipDurSec: number,
  rawFadeInSec: number,
  rawFadeOutSec: number
): void {
  const { fadeIn, fadeOut } = normalizeFades(fullClipDurSec, rawFadeInSec, rawFadeOutSec);

  if (fadeIn === 0 && fadeOut === 0) {
    gainParam.setValueAtTime(baseGain, whenSec);
    return;
  }

  const segStart = Math.max(0, clipOffsetStartSec);
  const segEnd = Math.min(fullClipDurSec, segStart + Math.max(0, playDurSec));
  if (segEnd <= segStart) {
    gainParam.setValueAtTime(
      baseGain * evaluateFadeEnvelope(segStart, fullClipDurSec, fadeIn, fadeOut),
      whenSec
    );
    return;
  }

  // Anchor starting gain exactly at playback start
  const startEnv = evaluateFadeEnvelope(segStart, fullClipDurSec, fadeIn, fadeOut);
  gainParam.setValueAtTime(baseGain * startEnv, whenSec);

  // Region 1: Fade-In [0, fadeIn]
  const fiA = Math.max(segStart, 0);
  const fiB = Math.min(segEnd, fadeIn);
  if (fiB > fiA + 0.0005) {
    for (let i = 1; i <= CURVE_SEGMENTS; i++) {
      const t = fiA + ((fiB - fiA) * i) / CURVE_SEGMENTS;
      const val = baseGain * evaluateFadeEnvelope(t, fullClipDurSec, fadeIn, fadeOut);
      gainParam.linearRampToValueAtTime(val, whenSec + (t - segStart));
    }
  }

  // Region 2: Sustain [fadeIn, fullClipDurSec - fadeOut]
  const fadeOutStart = fullClipDurSec - fadeOut;
  const susA = Math.max(segStart, fadeIn);
  const susB = Math.min(segEnd, fadeOutStart);
  if (susB > susA + 0.0005) {
    // Hold flat at baseGain until the end of the sustain region so any following ramp starts here
    gainParam.linearRampToValueAtTime(baseGain, whenSec + (susB - segStart));
  }

  // Region 3: Fade-Out [fullClipDurSec - fadeOut, fullClipDurSec]
  const foA = Math.max(segStart, fadeOutStart);
  const foB = Math.min(segEnd, fullClipDurSec);
  if (foB > foA + 0.0005) {
    for (let i = 1; i <= CURVE_SEGMENTS; i++) {
      const t = foA + ((foB - foA) * i) / CURVE_SEGMENTS;
      const val = baseGain * evaluateFadeEnvelope(t, fullClipDurSec, fadeIn, fadeOut);
      gainParam.linearRampToValueAtTime(val, whenSec + (t - segStart));
    }
  }
}

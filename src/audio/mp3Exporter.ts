import { Mp3Encoder } from '@breezystack/lamejs';
import type { AudioAsset, Project } from '../types/studio';
import { beatsToSeconds } from '../types/studio';
import { buildTrackEffectsChain, getPlaybackRateForVoiceFx } from './effectsChain';
import { scheduleClipFadeGain } from './clipEnvelope';
import { audioBufferToWavBlob } from './wavUtils';

export interface ExportProgress {
  stage: 'rendering' | 'encoding' | 'done';
  percent: number;
  message: string;
}

/**
 * Computes the end beat of the project based on the furthest clip (or loop region if chosen).
 */
export function getProjectContentEndBeat(project: Project): number {
  let maxBeat = 0;
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      const end = clip.startBeat + clip.durationBeats;
      if (end > maxBeat) maxBeat = end;
    }
  }
  return maxBeat;
}

/**
 * Renders the full multi-track project with all FX, volumes, mutes, solos, and loops offline.
 */
export async function renderProjectMixdown(
  project: Project,
  assets: Map<string, AudioAsset>,
  onProgress?: (progress: ExportProgress) => void
): Promise<AudioBuffer> {
  const contentEndBeat = getProjectContentEndBeat(project);
  if (contentEndBeat <= 0) {
    throw new Error('Add at least one beat, loop, or recording before exporting!');
  }

  onProgress?.({
    stage: 'rendering',
    percent: 10,
    message: 'Mixing tracks & audio effects...',
  });

  const sampleRate = 44100;
  const contentSec = beatsToSeconds(contentEndBeat, project.bpm);
  // Add 1.6s tail for echo / reverb rings to fade naturally
  const tailSec = 1.6;
  const totalFrames = Math.ceil((contentSec + tailSec) * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const masterGain = offline.createGain();
  masterGain.gain.value = project.masterVolume;

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2.5;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;

  masterGain.connect(limiter);
  limiter.connect(offline.destination);

  const anySolo = project.tracks.some((t) => t.solo);

  for (const track of project.tracks) {
    const audible = anySolo ? track.solo : !track.muted;
    if (!audible || track.clips.length === 0) continue;

    const chain = buildTrackEffectsChain(
      offline,
      masterGain,
      track.effects,
      project.bpm,
      track.volume,
      track.pan,
      0
    );

    const playbackRate = getPlaybackRateForVoiceFx(track.effects.voiceFx);

    for (const clip of track.clips) {
      const asset = assets.get(clip.audioAssetId);
      if (!asset?.buffer) continue;

      const startSec = beatsToSeconds(clip.startBeat, project.bpm);
      const durSec = beatsToSeconds(clip.durationBeats, project.bpm);
      const baseGain = clip.gain ?? 1;
      const fadeInSec = beatsToSeconds(clip.fadeInBeats ?? 0, project.bpm);
      const fadeOutSec = beatsToSeconds(clip.fadeOutBeats ?? 0, project.bpm);

      const src = offline.createBufferSource();
      src.buffer = asset.buffer;
      src.playbackRate.value = playbackRate;

      const clipGain = offline.createGain();
      clipGain.gain.value = baseGain;
      src.connect(clipGain);
      clipGain.connect(chain.input);

      if (clip.loopable && clip.offsetSeconds < 0.02) {
        src.loop = true;
        src.loopStart = 0;
        src.loopEnd = asset.buffer.duration;
        scheduleClipFadeGain(
          clipGain.gain,
          baseGain,
          startSec,
          0,
          durSec,
          durSec,
          fadeInSec,
          fadeOutSec
        );
        src.start(startSec, 0, durSec);
      } else {
        const remainingBuf = Math.max(0, asset.buffer.duration - clip.offsetSeconds);
        const playable = Math.min(durSec, remainingBuf / playbackRate);
        if (playable > 0.005) {
          scheduleClipFadeGain(
            clipGain.gain,
            baseGain,
            startSec,
            0,
            playable,
            durSec,
            fadeInSec,
            fadeOutSec
          );
          src.start(startSec, clip.offsetSeconds, playable);
        }
      }
    }
  }

  onProgress?.({
    stage: 'rendering',
    percent: 32,
    message: 'Rendering stereo master audio...',
  });

  const rendered = await offline.startRendering();
  return rendered;
}

function floatTo16BitPCM(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return output;
}

/**
 * Encodes an AudioBuffer to an MP3 Blob using lamejs in non-blocking chunks.
 */
export async function encodeAudioBufferToMp3(
  buffer: AudioBuffer,
  kbps = 192,
  onProgress?: (progress: ExportProgress) => void
): Promise<Blob> {
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const leftFloat = buffer.getChannelData(0);
  const rightFloat = channels > 1 ? buffer.getChannelData(1) : leftFloat;

  const leftPcm = floatTo16BitPCM(leftFloat);
  const rightPcm = channels > 1 ? floatTo16BitPCM(rightFloat) : leftPcm;

  const mp3Chunks: BlobPart[] = [];
  const blockSize = 1152;
  const totalSamples = leftPcm.length;
  const yieldInterval = blockSize * 45;

  for (let i = 0; i < totalSamples; i += blockSize) {
    const leftSlice = leftPcm.subarray(i, i + blockSize);
    const rightSlice = rightPcm.subarray(i, i + blockSize);
    const mp3buf =
      channels > 1
        ? encoder.encodeBuffer(leftSlice, rightSlice)
        : encoder.encodeBuffer(leftSlice);

    if (mp3buf.length > 0) {
      mp3Chunks.push(new Uint8Array(mp3buf));
    }

    if (i % yieldInterval === 0) {
      const pct = 40 + Math.round((i / totalSamples) * 55);
      onProgress?.({
        stage: 'encoding',
        percent: Math.min(96, pct),
        message: `Encoding MP3... ${Math.round((i / totalSamples) * 100)}%`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) {
    mp3Chunks.push(new Uint8Array(endBuf));
  }

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: 'MP3 ready!',
  });

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

export async function exportProjectToAudioFile(
  project: Project,
  assets: Map<string, AudioAsset>,
  format: 'mp3' | 'wav',
  onProgress?: (progress: ExportProgress) => void
): Promise<{ blob: Blob; filename: string }> {
  const rendered = await renderProjectMixdown(project, assets, onProgress);

  const safeName =
    project.name
      .trim()
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .replace(/\s+/g, '_') || 'My_NeonBeat_Song';

  if (format === 'wav') {
    onProgress?.({ stage: 'encoding', percent: 85, message: 'Packing WAV audio...' });
    const blob = audioBufferToWavBlob(rendered);
    onProgress?.({ stage: 'done', percent: 100, message: 'WAV ready!' });
    return { blob, filename: `${safeName}.wav` };
  }

  const blob = await encodeAudioBufferToMp3(rendered, 192, onProgress);
  return { blob, filename: `${safeName}.mp3` };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 250);
}

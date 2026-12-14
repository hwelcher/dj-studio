import type { AudioAsset, Project, Track } from '../types/studio';
import { beatsToSeconds } from '../types/studio';
import { buildTrackEffectsChain, getPlaybackRateForVoiceFx, type TrackAudioChain } from './effectsChain';
import { scheduleClipFadeGain } from './clipEnvelope';

interface ActivePlaybackState {
  startCtxTime: number;
  startBeat: number;
  bpm: number;
  sources: AudioBufferSourceNode[];
  chains: Map<string, TrackAudioChain>;
  loopEnabled: boolean;
  loopStartBeat: number;
  loopEndBeat: number;
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private playback: ActivePlaybackState | null = null;
  private previewSource: AudioBufferSourceNode | null = null;

  // Mic recording state
  private micStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private micChunks: Blob[] = [];
  private micAnalyser: AnalyserNode | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;

  getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getMasterInput(): AudioNode {
    this.getContext();
    return this.masterGain!;
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  setMasterVolume(vol: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.25, vol)), this.ctx.currentTime, 0.02);
    }
  }

  async decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.getContext();
    const arrayBuffer = await blob.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  }

  /**
   * Plays a short one-shot metronome / count-in click.
   */
  playMetronomeClick(accent = false) {
    const ctx = this.getContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1200 : 840, now);
    gain.gain.setValueAtTime(accent ? 0.35 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.getMasterInput());
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /**
   * Plays a quick preview of an AudioBuffer (e.g., from Loop Library).
   */
  previewBuffer(buffer: AudioBuffer, onEnded?: () => void) {
    this.stopPreview();
    const ctx = this.getContext();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.getMasterInput());
    src.onended = () => {
      if (this.previewSource === src) {
        this.previewSource = null;
        onEnded?.();
      }
    };
    this.previewSource = src;
    src.start(ctx.currentTime);
  }

  stopPreview() {
    if (this.previewSource) {
      try {
        this.previewSource.stop();
        this.previewSource.disconnect();
      } catch {
        // ignore
      }
      this.previewSource = null;
    }
  }

  /**
   * Schedules and starts multi-track playback from `fromBeat`.
   */
  startPlayback(
    project: Project,
    assets: Map<string, AudioAsset>,
    fromBeat: number
  ) {
    this.stopPlayback();
    const ctx = this.getContext();
    this.setMasterVolume(project.masterVolume);

    const startCtxTime = ctx.currentTime + 0.04;
    const sources: AudioBufferSourceNode[] = [];
    const chains = new Map<string, TrackAudioChain>();

    const anySolo = project.tracks.some((t) => t.solo);

    // If loop region is enabled and we're starting inside or before loopEnd, constrain schedule window
    const maxBeat = project.loopEnabled && project.loopEndBeat > project.loopStartBeat
      ? project.loopEndBeat
      : project.totalBeats;

    for (const track of project.tracks) {
      const effectiveAudible = anySolo ? track.solo : !track.muted;
      const trackVol = effectiveAudible ? track.volume : 0;

      const chain = buildTrackEffectsChain(
        ctx,
        this.getMasterInput(),
        track.effects,
        project.bpm,
        trackVol,
        track.pan,
        startCtxTime
      );
      chains.set(track.id, chain);

      const playbackRate = getPlaybackRateForVoiceFx(track.effects.voiceFx);

      for (const clip of track.clips) {
        const asset = assets.get(clip.audioAssetId);
        if (!asset?.buffer) continue;

        const clipStartBeat = clip.startBeat;
        const clipEndBeat = Math.min(maxBeat, clip.startBeat + clip.durationBeats);

        if (clipEndBeat <= fromBeat || clipStartBeat >= maxBeat) continue;

        const fullClipDurSec = beatsToSeconds(clip.durationBeats, project.bpm);
        const clipDurationSec = beatsToSeconds(clipEndBeat - clipStartBeat, project.bpm);
        const startOffsetIntoClipSec = fromBeat > clipStartBeat
          ? beatsToSeconds(fromBeat - clipStartBeat, project.bpm)
          : 0;
        const remainingClipSec = clipDurationSec - startOffsetIntoClipSec;
        if (remainingClipSec <= 0.005) continue;

        const whenSec = startCtxTime + Math.max(0, beatsToSeconds(clipStartBeat - fromBeat, project.bpm));
        const baseGain = clip.gain ?? 1;
        const fadeInSec = beatsToSeconds(clip.fadeInBeats ?? 0, project.bpm);
        const fadeOutSec = beatsToSeconds(clip.fadeOutBeats ?? 0, project.bpm);

        const src = ctx.createBufferSource();
        src.buffer = asset.buffer;
        src.playbackRate.value = playbackRate;

        const clipGain = ctx.createGain();
        clipGain.gain.value = baseGain;
        src.connect(clipGain);
        clipGain.connect(chain.input);

        const bufDur = asset.buffer.duration;
        const effectiveSrcSpan = Math.max(0.05, bufDur - clip.offsetSeconds);

        if (clip.loopable && clip.offsetSeconds < 0.02) {
          src.loop = true;
          src.loopStart = 0;
          src.loopEnd = bufDur;
          const bufOffset = (startOffsetIntoClipSec * playbackRate) % bufDur;
          scheduleClipFadeGain(
            clipGain.gain,
            baseGain,
            whenSec,
            startOffsetIntoClipSec,
            remainingClipSec,
            fullClipDurSec,
            fadeInSec,
            fadeOutSec
          );
          src.start(whenSec, bufOffset, remainingClipSec);
        } else {
          const bufOffset = clip.offsetSeconds + startOffsetIntoClipSec * playbackRate;
          if (bufOffset < bufDur - 0.01) {
            const playable = Math.min(remainingClipSec, (effectiveSrcSpan - startOffsetIntoClipSec * playbackRate) / playbackRate);
            if (playable > 0.005) {
              scheduleClipFadeGain(
                clipGain.gain,
                baseGain,
                whenSec,
                startOffsetIntoClipSec,
                playable,
                fullClipDurSec,
                fadeInSec,
                fadeOutSec
              );
              src.start(whenSec, bufOffset, playable);
            }
          }
        }

        sources.push(src);
      }
    }

    this.playback = {
      startCtxTime,
      startBeat: fromBeat,
      bpm: project.bpm,
      sources,
      chains,
      loopEnabled: project.loopEnabled,
      loopStartBeat: project.loopStartBeat,
      loopEndBeat: project.loopEndBeat,
    };
  }

  /**
   * Updates track mute/solo/volume/pan live while playing without restarting audio!
   */
  updateLiveMixer(tracks: Track[]) {
    if (!this.playback || !this.ctx) return;
    const anySolo = tracks.some((t) => t.solo);
    const now = this.ctx.currentTime;
    for (const track of tracks) {
      const chain = this.playback.chains.get(track.id);
      if (!chain) continue;
      const audible = anySolo ? track.solo : !track.muted;
      chain.outputGain.gain.setTargetAtTime(audible ? track.volume : 0, now, 0.018);
      chain.panner.pan.setTargetAtTime(track.pan, now, 0.018);
    }
  }

  getCurrentBeat(): number | null {
    if (!this.playback || !this.ctx) return null;
    const elapsedSec = Math.max(0, this.ctx.currentTime - this.playback.startCtxTime);
    const elapsedBeats = (elapsedSec * this.playback.bpm) / 60;
    return this.playback.startBeat + elapsedBeats;
  }

  isPlaying(): boolean {
    return this.playback !== null;
  }

  stopPlayback() {
    if (!this.playback) return;
    for (const src of this.playback.sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    for (const chain of this.playback.chains.values()) {
      chain.cleanup();
    }
    this.playback = null;
  }

  // ==================== MICROPHONE RECORDING ====================

  async startMicRecording(): Promise<void> {
    const ctx = this.getContext();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone recording is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.micStream = stream;

    // Live level meter analyser (NOT routed to speakers to prevent feedback!)
    this.micSourceNode = ctx.createMediaStreamSource(stream);
    this.micAnalyser = ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micSourceNode.connect(this.micAnalyser);

    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg',
    ];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

    this.micChunks = [];
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.micChunks.push(e.data);
      }
    };

    this.mediaRecorder = recorder;
    recorder.start(100);
  }

  getMicLevel(): number {
    if (!this.micAnalyser) return 0;
    const data = new Uint8Array(this.micAnalyser.fftSize);
    this.micAnalyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / data.length);
    return Math.min(1, rms * 3.5);
  }

  async stopMicRecording(): Promise<Blob | null> {
    if (!this.mediaRecorder) return null;

    const recorder = this.mediaRecorder;
    const blobPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/webm';
        resolve(new Blob(this.micChunks, { type }));
      };
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const blob = await blobPromise;
    this.cleanupMic();
    return blob.size > 0 ? blob : null;
  }

  cancelMicRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.stop();
    }
    this.cleanupMic();
  }

  private cleanupMic() {
    this.mediaRecorder = null;
    this.micChunks = [];
    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.micSourceNode = null;
    }
    this.micAnalyser = null;
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
  }
}

export const audioEngine = new StudioAudioEngine();

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Sparkles, AlertCircle, Volume2 } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';

interface MicRecorderDrawerProps {
  bpm: number;
  selectedTrackName: string;
  isRecording: boolean;
  onRecordingStateChange: (recording: boolean) => void;
  onStartBackgroundPlayback: () => void;
  onStopBackgroundPlayback: () => void;
  onSaveMicBlob: (blob: Blob, startBeat: number) => Promise<void>;
  onOpenFx: () => void;
  currentBeat: number;
}

export const MicRecorderDrawer: React.FC<MicRecorderDrawerProps> = ({
  bpm,
  selectedTrackName,
  isRecording,
  onRecordingStateChange,
  onStartBackgroundPlayback,
  onStopBackgroundPlayback,
  onSaveMicBlob,
  onOpenFx,
  currentBeat,
}) => {
  const [useCountIn, setUseCountIn] = useState(true);
  const [playBacking, setPlayBacking] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const startBeatRef = useRef(0);
  const startTimeRef = useRef(0);

  // Animate mic input level meter while recording
  useEffect(() => {
    if (!isRecording) {
      setLevel(0);
      return;
    }
    let rafId = 0;
    const loop = () => {
      setLevel(audioEngine.getMicLevel());
      setElapsed((performance.now() - startTimeRef.current) / 1000);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isRecording]);

  const beginCapture = async () => {
    setErrorMsg(null);
    setJustSaved(false);
    try {
      await audioEngine.startMicRecording();
      startTimeRef.current = performance.now();
      onRecordingStateChange(true);
      if (playBacking) onStartBackgroundPlayback();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access microphone. Please allow microphone permission in your browser.';
      setErrorMsg(msg);
      onRecordingStateChange(false);
    }
  };

  const handleStartClick = () => {
    setErrorMsg(null);
    setJustSaved(false);
    startBeatRef.current = currentBeat;

    if (!useCountIn) {
      void beginCapture();
      return;
    }

    let c = 4;
    setCountdown(c);
    audioEngine.playMetronomeClick(true);
    const beatMs = (60 / bpm) * 1000;
    const timer = window.setInterval(() => {
      c -= 1;
      if (c > 0) {
        setCountdown(c);
        audioEngine.playMetronomeClick(false);
      } else {
        window.clearInterval(timer);
        setCountdown(null);
        void beginCapture();
      }
    }, beatMs);
  };

  const handleStopClick = async () => {
    onRecordingStateChange(false);
    if (playBacking) onStopBackgroundPlayback();
    const blob = await audioEngine.stopMicRecording();
    if (blob) {
      await onSaveMicBlob(blob, startBeatRef.current);
      setJustSaved(true);
    }
  };

  const meterBars = 24;

  return (
    <div className="h-full flex flex-col justify-center items-center gap-4 p-4 bg-[#0c1021]">
      <div className="w-full max-w-2xl rounded-2xl bg-[#12172d] border border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Big Neon Record Trigger */}
        <div className="flex items-center gap-4">
          {countdown !== null ? (
            <div className="w-16 h-16 rounded-2xl bg-amber-400 text-slate-950 font-black text-3xl flex items-center justify-center shadow-[0_0_24px_rgba(255,184,0,0.7)] animate-bounce">
              {countdown}
            </div>
          ) : isRecording ? (
            <button
              onClick={handleStopClick}
              className="w-16 h-16 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center animate-pulse-record transition cursor-pointer"
              title="Stop Recording"
            >
              <Square className="w-7 h-7 fill-current" />
            </button>
          ) : (
            <button
              onClick={handleStartClick}
              className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-fuchsia-600 hover:brightness-110 text-white flex items-center justify-center shadow-[0_0_24px_rgba(244,63,94,0.5)] transition cursor-pointer"
              title="Start Microphone Recording"
            >
              <Mic className="w-8 h-8" />
            </button>
          )}

          <div>
            <div className="text-sm font-black text-white flex items-center gap-2">
              {countdown !== null
                ? 'Get ready to sing or beatbox!'
                : isRecording
                  ? `Recording live... ${elapsed.toFixed(1)}s`
                  : `Record Mic onto "${selectedTrackName}"`}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isRecording
                ? 'Hit the red Stop button when you finish your take!'
                : 'Sing, rap, beatbox, or record funny sound effects with your mic.'}
            </p>

            {/* Toggles */}
            <div className="flex items-center gap-4 mt-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCountIn}
                  disabled={isRecording}
                  onChange={(e) => setUseCountIn(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>1-2-3-4 Count-In</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={playBacking}
                  disabled={isRecording}
                  onChange={(e) => setPlayBacking(e.target.checked)}
                  className="accent-cyan-400"
                />
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Play song while recording</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Input Level Meter */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <div className="flex items-end gap-1 h-12 px-3 py-2 rounded-xl bg-[#090d1b] border border-slate-800">
            {Array.from({ length: meterBars }).map((_, idx) => {
              const threshold = (idx + 1) / meterBars;
              const lit = isRecording && level >= threshold * 0.85;
              const color =
                idx < 14
                  ? 'bg-lime-400 shadow-[0_0_8px_rgba(57,255,20,0.8)]'
                  : idx < 19
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(255,184,0,0.8)]'
                    : 'bg-fuchsia-500 shadow-[0_0_8px_rgba(255,43,214,0.8)]';
              return (
                <div
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    lit ? `${color} h-full` : 'bg-slate-800 h-2'
                  }`}
                />
              );
            })}
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Mic Level
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs font-semibold max-w-2xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {justSaved && !isRecording && (
        <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-lime-400/15 border border-lime-400/50 text-lime-200 text-xs font-bold">
          <span>Awesome take! Your recording was added to the timeline.</span>
          <button
            onClick={onOpenFx}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-black cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Try Robot / Chipmunk FX!</span>
          </button>
        </div>
      )}
    </div>
  );
};

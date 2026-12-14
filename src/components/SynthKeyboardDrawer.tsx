import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Circle, Square, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  LiveSynth,
  renderSynthNotesToBuffer,
  SYNTH_PRESETS,
  type RecordedSynthNote,
  type SynthPresetId,
} from '../audio/synthEngine';
import { audioEngine } from '../audio/audioEngine';

interface SynthKeyboardDrawerProps {
  bpm: number;
  selectedTrackName: string;
  onStartBackgroundPlayback: () => void;
  onStopBackgroundPlayback: () => void;
  onSaveSynthRecording: (buffer: AudioBuffer, name: string, startBeat: number) => void;
  currentBeat: number;
}

interface KeySpec {
  offset: number; // semitone offset from base C
  label: string;
  isBlack: boolean;
  pcKey?: string;
}

const TWO_OCTAVE_KEYS: KeySpec[] = [
  { offset: 0, label: 'C', isBlack: false, pcKey: 'A' },
  { offset: 1, label: 'C#', isBlack: true, pcKey: 'W' },
  { offset: 2, label: 'D', isBlack: false, pcKey: 'S' },
  { offset: 3, label: 'D#', isBlack: true, pcKey: 'E' },
  { offset: 4, label: 'E', isBlack: false, pcKey: 'D' },
  { offset: 5, label: 'F', isBlack: false, pcKey: 'F' },
  { offset: 6, label: 'F#', isBlack: true, pcKey: 'T' },
  { offset: 7, label: 'G', isBlack: false, pcKey: 'G' },
  { offset: 8, label: 'G#', isBlack: true, pcKey: 'Y' },
  { offset: 9, label: 'A', isBlack: false, pcKey: 'H' },
  { offset: 10, label: 'A#', isBlack: true, pcKey: 'U' },
  { offset: 11, label: 'B', isBlack: false, pcKey: 'J' },
  { offset: 12, label: 'C', isBlack: false, pcKey: 'K' },
  { offset: 13, label: 'C#', isBlack: true, pcKey: 'O' },
  { offset: 14, label: 'D', isBlack: false, pcKey: 'L' },
  { offset: 15, label: 'D#', isBlack: true, pcKey: 'P' },
  { offset: 16, label: 'E', isBlack: false, pcKey: ';' },
  { offset: 17, label: 'F', isBlack: false },
  { offset: 18, label: 'F#', isBlack: true },
  { offset: 19, label: 'G', isBlack: false },
  { offset: 20, label: 'G#', isBlack: true },
  { offset: 21, label: 'A', isBlack: false },
  { offset: 22, label: 'A#', isBlack: true },
  { offset: 23, label: 'B', isBlack: false },
  { offset: 24, label: 'C', isBlack: false },
];

export const SynthKeyboardDrawer: React.FC<SynthKeyboardDrawerProps> = ({
  bpm,
  selectedTrackName,
  onStartBackgroundPlayback,
  onStopBackgroundPlayback,
  onSaveSynthRecording,
  currentBeat,
}) => {
  const [presetId, setPresetId] = useState<SynthPresetId>('neon-lead');
  const [octave, setOctave] = useState(4); // C4 = MIDI 60
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(new Set());

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recElapsed, setRecElapsed] = useState(0);
  const [playAlong, setPlayAlong] = useState(true);

  const synthRef = useRef<LiveSynth>(new LiveSynth());
  const isRecordingRef = useRef(false);
  const recStartPerfRef = useRef(0);
  const recStartBeatRef = useRef(0);
  const activeRecordedNotesRef = useRef<Map<number, { startSec: number; presetId: SynthPresetId }>>(new Map());
  const finishedNotesRef = useRef<RecordedSynthNote[]>([]);

  const baseMidi = (octave + 1) * 12; // octave 4 => 60 (Middle C)
  const activePreset = SYNTH_PRESETS.find((p) => p.id === presetId) ?? SYNTH_PRESETS[0];

  const handleNoteDown = useCallback(
    (midi: number) => {
      const ctx = audioEngine.getContext();
      synthRef.current.playNote(ctx, audioEngine.getMasterInput(), midi, presetId);
      setPressedMidis((prev) => {
        if (prev.has(midi)) return prev;
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      if (isRecordingRef.current) {
        const elapsed = (performance.now() - recStartPerfRef.current) / 1000;
        activeRecordedNotesRef.current.set(midi, { startSec: Math.max(0, elapsed), presetId });
      }
    },
    [presetId]
  );

  const handleNoteUp = useCallback((midi: number) => {
    synthRef.current.stopNote(midi);
    setPressedMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });

    if (isRecordingRef.current) {
      const active = activeRecordedNotesRef.current.get(midi);
      if (active) {
        const elapsed = (performance.now() - recStartPerfRef.current) / 1000;
        finishedNotesRef.current.push({
          midi,
          startSec: active.startSec,
          endSec: Math.max(active.startSec + 0.08, elapsed),
          presetId: active.presetId,
        });
        activeRecordedNotesRef.current.delete(midi);
      }
    }
  }, []);

  // Computer keyboard playback (A W S E D F T G Y H U J K O L P ;)
  useEffect(() => {
    const keyMap = new Map<string, number>();
    for (const k of TWO_OCTAVE_KEYS) {
      if (k.pcKey) keyMap.set(k.pcKey.toLowerCase(), baseMidi + k.offset);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const midi = keyMap.get(e.key.toLowerCase());
      if (midi !== undefined) {
        e.preventDefault();
        handleNoteDown(midi);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const midi = keyMap.get(e.key.toLowerCase());
      if (midi !== undefined) {
        handleNoteUp(midi);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      synthRef.current.stopAll();
    };
  }, [baseMidi, handleNoteDown, handleNoteUp]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecElapsed((performance.now() - recStartPerfRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const startSynthRecording = () => {
    // 4-beat count-in
    recStartBeatRef.current = currentBeat;
    finishedNotesRef.current = [];
    activeRecordedNotesRef.current.clear();

    let count = 4;
    setCountdown(count);
    audioEngine.playMetronomeClick(true);

    const beatMs = (60 / bpm) * 1000;
    const timer = window.setInterval(() => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        audioEngine.playMetronomeClick(false);
      } else {
        window.clearInterval(timer);
        setCountdown(null);
        recStartPerfRef.current = performance.now();
        isRecordingRef.current = true;
        setIsRecording(true);
        setRecElapsed(0);
        if (playAlong) onStartBackgroundPlayback();
      }
    }, beatMs);
  };

  const stopSynthRecording = async () => {
    const totalSec = Math.max(0.5, (performance.now() - recStartPerfRef.current) / 1000);
    // Close any still-held notes
    for (const [midi, active] of activeRecordedNotesRef.current.entries()) {
      finishedNotesRef.current.push({
        midi,
        startSec: active.startSec,
        endSec: Math.max(active.startSec + 0.1, totalSec),
        presetId: active.presetId,
      });
    }
    activeRecordedNotesRef.current.clear();
    isRecordingRef.current = false;
    setIsRecording(false);
    synthRef.current.stopAll();
    if (playAlong) onStopBackgroundPlayback();

    if (finishedNotesRef.current.length === 0) return;

    const buffer = await renderSynthNotesToBuffer(finishedNotesRef.current, totalSec);
    onSaveSynthRecording(buffer, `${activePreset.name} Jam`, recStartBeatRef.current);
  };

  const whiteKeys = TWO_OCTAVE_KEYS.filter((k) => !k.isBlack);
  const blackKeys = TWO_OCTAVE_KEYS.filter((k) => k.isBlack);

  // Compute left percentage for black keys relative to white keys
  const whiteOffsetMap = new Map<number, number>();
  whiteKeys.forEach((wk, idx) => whiteOffsetMap.set(wk.offset, idx));

  return (
    <div className="h-full flex flex-col gap-2.5 p-3 bg-[#0c1021]">
      {/* Top Toolbar: Sound Presets + Octave + Record */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {SYNTH_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => setPresetId(preset.id)}
              style={
                presetId === preset.id
                  ? {
                      borderColor: preset.color,
                      backgroundColor: `${preset.color}24`,
                      boxShadow: `0 0 12px ${preset.color}44`,
                    }
                  : undefined
              }
              className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                presetId === preset.id
                  ? 'text-white'
                  : 'bg-[#141a33] border-slate-700/80 text-slate-300 hover:text-white'
              }`}
            >
              {preset.emoji} {preset.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Octave switcher */}
          <div className="flex items-center gap-1 bg-[#141a33] px-2 py-1 rounded-xl border border-slate-700 text-xs">
            <button
              onClick={() => setOctave((o) => Math.max(2, o - 1))}
              className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Lower Octave"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num font-bold text-cyan-200 px-1">Oct {octave}</span>
            <button
              onClick={() => setOctave((o) => Math.min(6, o + 1))}
              className="p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Higher Octave"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <label className="hidden lg:flex items-center gap-1.5 text-xs font-semibold text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={playAlong}
              onChange={(e) => setPlayAlong(e.target.checked)}
              className="accent-cyan-400 rounded"
            />
            <span>Play beat while recording</span>
          </label>

          {countdown !== null ? (
            <div className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs animate-pulse">
              Get ready... {countdown}
            </div>
          ) : isRecording ? (
            <button
              onClick={stopSynthRecording}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500 text-white font-black text-xs animate-pulse-record cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop & Save ({recElapsed.toFixed(1)}s)</span>
            </button>
          ) : (
            <button
              onClick={startSynthRecording}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-500/60 font-black text-xs transition cursor-pointer"
            >
              <Circle className="w-3.5 h-3.5 fill-current" />
              <span>Record to "{selectedTrackName}"</span>
            </button>
          )}
        </div>
      </div>

      {/* Playable 2-Octave Glowing Cyber Keyboard */}
      <div className="flex-1 min-h-[120px] relative select-none rounded-2xl overflow-hidden border border-slate-800 bg-[#080b16] p-2">
        <div className="relative w-full h-full flex gap-1">
          {whiteKeys.map((wk) => {
            const midi = baseMidi + wk.offset;
            const active = pressedMidis.has(midi);
            return (
              <button
                key={wk.offset}
                onMouseDown={() => handleNoteDown(midi)}
                onMouseUp={() => handleNoteUp(midi)}
                onMouseLeave={() => {
                  if (active) handleNoteUp(midi);
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  handleNoteDown(midi);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  handleNoteUp(midi);
                }}
                style={
                  active
                    ? {
                        backgroundColor: activePreset.color,
                        boxShadow: `0 0 22px ${activePreset.color}`,
                      }
                    : undefined
                }
                className={`flex-1 h-full rounded-b-xl border flex flex-col items-center justify-end pb-2 transition-all cursor-pointer ${
                  active
                    ? 'border-white text-slate-950 translate-y-0.5'
                    : 'bg-gradient-to-b from-slate-100 to-slate-300 hover:from-white hover:to-cyan-100 border-slate-400 text-slate-700'
                }`}
              >
                {wk.pcKey && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded mb-1 ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-900/10 text-slate-600'
                    }`}
                  >
                    {wk.pcKey}
                  </span>
                )}
                <span className="text-[10px] font-bold opacity-80">
                  {wk.label}
                  {wk.offset === 0 ? octave : wk.offset === 12 ? octave + 1 : wk.offset === 24 ? octave + 2 : ''}
                </span>
              </button>
            );
          })}

          {/* Black Keys Overlay */}
          {blackKeys.map((bk) => {
            const prevWhiteIdx = whiteOffsetMap.get(bk.offset - 1) ?? 0;
            const leftPct = ((prevWhiteIdx + 0.68) / whiteKeys.length) * 100;
            const widthPct = (0.64 / whiteKeys.length) * 100;
            const midi = baseMidi + bk.offset;
            const active = pressedMidis.has(midi);

            return (
              <button
                key={bk.offset}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  handleNoteDown(midi);
                }}
                onMouseUp={(e) => {
                  e.stopPropagation();
                  handleNoteUp(midi);
                }}
                onMouseLeave={() => {
                  if (active) handleNoteUp(midi);
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleNoteDown(midi);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleNoteUp(midi);
                }}
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  ...(active
                    ? {
                        backgroundColor: activePreset.color,
                        boxShadow: `0 0 18px ${activePreset.color}`,
                      }
                    : {}),
                }}
                className={`absolute top-0 h-[60%] z-20 rounded-b-lg border flex flex-col items-center justify-end pb-1.5 transition-all cursor-pointer ${
                  active
                    ? 'border-white text-slate-950 translate-y-0.5'
                    : 'bg-gradient-to-b from-[#1a1f36] to-[#080b14] hover:from-[#262f52] border-slate-700 text-slate-300 shadow-lg'
                }`}
              >
                {bk.pcKey && (
                  <span className="text-[9px] font-black opacity-85">{bk.pcKey}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-[11px] text-slate-400 flex items-center justify-between">
        <span>Tip: Play notes using your mouse OR keyboard keys <strong className="text-cyan-300">A S D F G H J K</strong> (white) & <strong className="text-fuchsia-300">W E T Y U</strong> (black)!</span>
      </div>
    </div>
  );
};

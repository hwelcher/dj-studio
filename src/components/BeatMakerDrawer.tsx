import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, PlusCircle, Sparkles, Trash2, Shuffle } from 'lucide-react';
import type { DrumInstrumentId, DrumPattern } from '../types/studio';
import {
  createEmptyDrumGrid,
  DRUM_INSTRUMENTS,
  DRUM_PRESETS,
  triggerDrumSound,
} from '../audio/drumSynth';
import { audioEngine } from '../audio/audioEngine';

interface BeatMakerDrawerProps {
  bpm: number;
  editingClip?: { trackId: string; clipId: string; pattern: DrumPattern } | null;
  onDropBeat: (pattern: DrumPattern, barsToLoop: number, editingTarget?: { trackId: string; clipId: string }) => void;
  onCancelEdit?: () => void;
}

export const BeatMakerDrawer: React.FC<BeatMakerDrawerProps> = ({
  bpm,
  editingClip,
  onDropBeat,
  onCancelEdit,
}) => {
  const [patternName, setPatternName] = useState(editingClip?.pattern.name || 'EDM Neon Drop');
  const [grid, setGrid] = useState<Record<DrumInstrumentId, boolean[]>>(
    () =>
      editingClip?.pattern.grid
        ? JSON.parse(JSON.stringify(editingClip.pattern.grid))
        : JSON.parse(JSON.stringify(DRUM_PRESETS[1].grid))
  );
  const [barsCount, setBarsCount] = useState(4);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);

  const gridRef = useRef(grid);
  gridRef.current = grid;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  // Sync if user clicks "Edit Beat" on a different clip
  useEffect(() => {
    if (editingClip) {
      setPatternName(editingClip.pattern.name);
      setGrid(JSON.parse(JSON.stringify(editingClip.pattern.grid)));
    }
  }, [editingClip]);

  // Step sequencer preview loop
  useEffect(() => {
    if (!isPreviewing) {
      setActiveStep(-1);
      return;
    }

    let step = 0;
    let timerId = 0;

    const tick = () => {
      const ctx = audioEngine.getContext();
      const dest = audioEngine.getMasterInput();
      const now = ctx.currentTime + 0.01;
      const currentGrid = gridRef.current;

      for (const inst of DRUM_INSTRUMENTS) {
        if (currentGrid[inst.id]?.[step]) {
          triggerDrumSound(ctx, dest, inst.id, now, step % 4 === 0 ? 1 : 0.85);
        }
      }

      setActiveStep(step);
      step = (step + 1) % 16;
      const stepMs = (60 / bpmRef.current / 4) * 1000;
      timerId = window.setTimeout(tick, stepMs);
    };

    tick();
    return () => window.clearTimeout(timerId);
  }, [isPreviewing]);

  const toggleCell = (instId: DrumInstrumentId, stepIdx: number) => {
    setGrid((prev) => {
      const nextRow = [...prev[instId]];
      nextRow[stepIdx] = !nextRow[stepIdx];
      if (nextRow[stepIdx] && !isPreviewing) {
        const ctx = audioEngine.getContext();
        triggerDrumSound(ctx, audioEngine.getMasterInput(), instId, ctx.currentTime, 0.9);
      }
      return { ...prev, [instId]: nextRow };
    });
  };

  const previewSingleDrum = (instId: DrumInstrumentId) => {
    const ctx = audioEngine.getContext();
    triggerDrumSound(ctx, audioEngine.getMasterInput(), instId, ctx.currentTime, 0.95);
  };

  const applyPreset = (presetIdx: number) => {
    const preset = DRUM_PRESETS[presetIdx];
    setPatternName(preset.name);
    setGrid(JSON.parse(JSON.stringify(preset.grid)));
  };

  const randomizeBeat = () => {
    const next = createEmptyDrumGrid(16);
    next.kick[0] = true;
    next.snare[4] = true;
    next.snare[12] = true;
    for (let i = 0; i < 16; i++) {
      if (i !== 0 && Math.random() < 0.22) next.kick[i] = true;
      if (i % 2 === 0 && Math.random() < 0.75) next.hihat[i] = true;
      if (i % 2 === 1 && Math.random() < 0.25) next.hihat[i] = true;
      if ((i === 4 || i === 12) && Math.random() < 0.6) next.clap[i] = true;
      if (Math.random() < 0.12) next.openhat[i] = true;
      if (i >= 12 && Math.random() < 0.28) next.tom[i] = true;
      if (Math.random() < 0.1) next.zap[i] = true;
    }
    setPatternName('Lucky Mix Beat');
    setGrid(next);
  };

  const handleDrop = () => {
    setIsPreviewing(false);
    const pattern: DrumPattern = {
      steps: 16,
      bpmRendered: bpm,
      name: patternName.trim() || 'Custom Beat',
      grid: JSON.parse(JSON.stringify(grid)),
    };
    onDropBeat(
      pattern,
      barsCount,
      editingClip ? { trackId: editingClip.trackId, clipId: editingClip.clipId } : undefined
    );
  };

  return (
    <div className="h-full flex flex-col gap-2.5 p-3 bg-[#0c1021]">
      {/* Top Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setIsPreviewing((p) => !p)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${
              isPreviewing
                ? 'bg-lime-400 text-slate-950 shadow-[0_0_16px_rgba(57,255,20,0.6)]'
                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_14px_rgba(0,245,255,0.45)]'
            }`}
          >
            {isPreviewing ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPreviewing ? 'Stop Preview' : 'Test Beat'}</span>
          </button>

          <div className="h-5 w-[1px] bg-slate-800 mx-1 hidden sm:block" />

          {/* Fun Preset Buttons */}
          {DRUM_PRESETS.map((preset, idx) => (
            <button
              key={preset.id}
              onClick={() => applyPreset(idx)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                patternName === preset.name
                  ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200'
                  : 'bg-[#141a33] border-slate-700/80 text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              {preset.emoji} {preset.name.split(' ')[0]}
            </button>
          ))}

          <button
            onClick={randomizeBeat}
            title="Create a surprise random beat!"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-500/20 border border-purple-400/50 text-purple-200 hover:bg-purple-500/30 transition cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Surprise!</span>
          </button>

          <button
            onClick={() => {
              setGrid(createEmptyDrumGrid(16));
              setPatternName('Custom Beat');
            }}
            title="Clear all pads"
            className="p-1.5 rounded-lg bg-[#141a33] border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-400/50 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Name + Length + Drop Button */}
        <div className="flex items-center gap-2">
          {!editingClip && (
            <div className="hidden md:flex items-center gap-1 bg-[#141a33] px-2 py-1 rounded-lg border border-slate-700 text-xs">
              <span className="text-slate-400 font-semibold">Length:</span>
              {[1, 2, 4].map((b) => (
                <button
                  key={b}
                  onClick={() => setBarsCount(b)}
                  className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                    barsCount === b
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {b} {b === 1 ? 'bar' : 'bars'}
                </button>
              ))}
            </div>
          )}

          {editingClip && onCancelEdit && (
            <button
              onClick={onCancelEdit}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          )}

          <button
            onClick={handleDrop}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-lime-400 hover:brightness-110 text-slate-950 font-black text-xs shadow-[0_0_16px_rgba(0,245,255,0.4)] transition cursor-pointer"
          >
            {editingClip ? <Sparkles className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
            <span>{editingClip ? 'Update Beat on Track' : 'Drop Beat on Track'}</span>
          </button>
        </div>
      </div>

      {/* 16-Step Neon Pad Grid */}
      <div className="flex-1 overflow-y-auto pr-1 flex flex-col justify-start gap-1">
        {DRUM_INSTRUMENTS.map((inst) => (
          <div key={inst.id} className="flex items-center gap-1.5">
            {/* Drum label button (auditions sound) */}
            <button
              onClick={() => previewSingleDrum(inst.id)}
              className="w-24 sm:w-28 shrink-0 h-6 px-2 rounded-lg bg-[#141a33] hover:bg-[#1e274a] border border-slate-700/80 flex items-center gap-1.5 text-left transition cursor-pointer"
              title={`Click to hear ${inst.label}`}
            >
              <span className="text-xs leading-none">{inst.emoji}</span>
              <span className="text-[11px] font-extrabold text-slate-200 truncate">
                {inst.shortLabel}
              </span>
            </button>

            {/* 16 Step Pads */}
            <div className="flex-1 grid grid-cols-16 gap-1">
              {Array.from({ length: 16 }).map((_, stepIdx) => {
                const isOn = grid[inst.id]?.[stepIdx];
                const isCurrent = activeStep === stepIdx;
                const isAltGroup = Math.floor(stepIdx / 4) % 2 === 1;

                return (
                  <button
                    key={stepIdx}
                    onClick={() => toggleCell(inst.id, stepIdx)}
                    style={
                      isOn
                        ? {
                            backgroundColor: inst.color,
                            boxShadow: `0 0 12px ${inst.color}99`,
                          }
                        : undefined
                    }
                    className={`h-6 rounded-md border transition-all cursor-pointer ${
                      isOn
                        ? 'border-white/70 scale-[1.03]'
                        : isAltGroup
                          ? 'bg-[#171e3a] border-slate-700/60 hover:border-slate-500'
                          : 'bg-[#11162c] border-slate-800 hover:border-slate-600'
                    } ${isCurrent ? 'ring-2 ring-white brightness-125' : ''}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  PlusCircle,
  Sparkles,
  Trash2,
  Shuffle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type {
  MelodyInstrumentId,
  MelodyPattern,
  MusicalScaleId,
  NoteHoldMode,
} from '../types/studio';
import {
  createEmptyMelodyGrid,
  generateSurpriseMelody,
  getNoteDurationForHold,
  getScaleRows,
  MELODY_INSTRUMENTS,
  MELODY_PRESETS,
  MUSICAL_SCALES,
  NOTE_NAMES,
  triggerMelodyNote,
} from '../audio/melodySynth';
import { audioEngine } from '../audio/audioEngine';

interface MelodyMakerDrawerProps {
  bpm: number;
  editingClip?: { trackId: string; clipId: string; pattern: MelodyPattern } | null;
  onDropMelody: (
    pattern: MelodyPattern,
    barsToLoop: number,
    editingTarget?: { trackId: string; clipId: string }
  ) => void;
  onCancelEdit?: () => void;
}

const DEFAULT_PRESET = MELODY_PRESETS[0]; // Pop Piano Chords

export const MelodyMakerDrawer: React.FC<MelodyMakerDrawerProps> = ({
  bpm,
  editingClip,
  onDropMelody,
  onCancelEdit,
}) => {
  const [patternName, setPatternName] = useState(
    editingClip?.pattern.name || DEFAULT_PRESET.name
  );
  const [instrumentId, setInstrumentId] = useState<MelodyInstrumentId>(
    editingClip?.pattern.instrumentId || DEFAULT_PRESET.instrumentId
  );
  const [rootNote, setRootNote] = useState<number>(
    editingClip?.pattern.rootNote ?? DEFAULT_PRESET.rootNote
  );
  const [scale, setScale] = useState<MusicalScaleId>(
    editingClip?.pattern.scale || DEFAULT_PRESET.scale
  );
  const [octave, setOctave] = useState<number>(
    editingClip?.pattern.octave ?? DEFAULT_PRESET.octave
  );
  const [noteHold, setNoteHold] = useState<NoteHoldMode>(
    editingClip?.pattern.noteHold || DEFAULT_PRESET.noteHold
  );
  const [grid, setGrid] = useState<boolean[][]>(() =>
    editingClip?.pattern.grid
      ? editingClip.pattern.grid.map((r) => [...r])
      : DEFAULT_PRESET.grid.map((r) => [...r])
  );

  const [barsCount, setBarsCount] = useState(4);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);

  // Paint-drag state (lets users click and drag to paint or erase notes smoothly)
  const paintModeRef = useRef<boolean | null>(null);

  const rows = useMemo(
    () => getScaleRows(rootNote, scale, octave),
    [rootNote, scale, octave]
  );

  // Fresh refs for step sequencer preview loop
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const instrumentRef = useRef(instrumentId);
  instrumentRef.current = instrumentId;
  const holdRef = useRef(noteHold);
  holdRef.current = noteHold;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  // Sync if user clicks "Edit Melody" or double-clicks a melody clip
  useEffect(() => {
    if (editingClip) {
      setPatternName(editingClip.pattern.name);
      setInstrumentId(editingClip.pattern.instrumentId);
      setRootNote(editingClip.pattern.rootNote);
      setScale(editingClip.pattern.scale);
      setOctave(editingClip.pattern.octave);
      setNoteHold(editingClip.pattern.noteHold);
      setGrid(editingClip.pattern.grid.map((r) => [...r]));
    }
  }, [editingClip]);

  // Clear paint-drag on mouseup anywhere
  useEffect(() => {
    const onMouseUp = () => {
      paintModeRef.current = null;
    };
    window.addEventListener('mouseup', onMouseUp);
    return () => window.removeEventListener('mouseup', onMouseUp);
  }, []);

  // 16-Step live preview loop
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
      const currentRows = rowsRef.current;
      const stepSec = 60 / bpmRef.current / 4;
      const noteDur = getNoteDurationForHold(stepSec, holdRef.current);

      let activeCount = 0;
      for (let r = 0; r < currentRows.length; r++) {
        if (currentGrid[r]?.[step]) activeCount++;
      }

      if (activeCount > 0) {
        const chordScale = activeCount > 1 ? 1 / Math.sqrt(activeCount) : 1;
        const vel = (step % 4 === 0 ? 0.95 : 0.82) * chordScale;
        for (let r = 0; r < currentRows.length; r++) {
          if (currentGrid[r]?.[step]) {
            triggerMelodyNote(
              ctx,
              dest,
              instrumentRef.current,
              currentRows[r].midi,
              now,
              noteDur,
              vel
            );
          }
        }
      }

      setActiveStep(step);
      step = (step + 1) % 16;
      timerId = window.setTimeout(tick, stepSec * 1000);
    };

    tick();
    return () => window.clearTimeout(timerId);
  }, [isPreviewing]);

  const auditionMidi = (midi: number, instOverride?: MelodyInstrumentId) => {
    const ctx = audioEngine.getContext();
    const stepSec = 60 / bpmRef.current / 4;
    const dur = Math.max(0.18, getNoteDurationForHold(stepSec, holdRef.current));
    triggerMelodyNote(
      ctx,
      audioEngine.getMasterInput(),
      instOverride ?? instrumentRef.current,
      midi,
      ctx.currentTime,
      dur,
      0.85
    );
  };

  const setCellValue = (rowIdx: number, stepIdx: number, nextVal: boolean) => {
    setGrid((prev) => {
      if (prev[rowIdx]?.[stepIdx] === nextVal) return prev;
      const next = prev.map((r, i) => (i === rowIdx ? [...r] : r));
      next[rowIdx][stepIdx] = nextVal;
      if (nextVal && !isPreviewing) {
        auditionMidi(rows[rowIdx].midi);
      }
      return next;
    });
  };

  const handleCellMouseDown = (rowIdx: number, stepIdx: number) => {
    const nextVal = !grid[rowIdx]?.[stepIdx];
    paintModeRef.current = nextVal;
    setCellValue(rowIdx, stepIdx, nextVal);
  };

  const handleCellMouseEnter = (rowIdx: number, stepIdx: number) => {
    if (paintModeRef.current === null) return;
    setCellValue(rowIdx, stepIdx, paintModeRef.current);
  };

  const handleSelectInstrument = (nextId: MelodyInstrumentId) => {
    const prevMeta = MELODY_INSTRUMENTS.find((i) => i.id === instrumentId);
    const nextMeta = MELODY_INSTRUMENTS.find((i) => i.id === nextId);
    setInstrumentId(nextId);

    // Smart octave adjustment when switching to/from Bass or Bells
    let previewOctave = octave;
    if (nextId === 'sub-bass' && octave >= 4) {
      previewOctave = 2;
      setOctave(2);
    } else if (prevMeta?.id === 'sub-bass' && nextId !== 'sub-bass' && octave <= 2 && nextMeta) {
      previewOctave = nextMeta.defaultOctave;
      setOctave(nextMeta.defaultOctave);
    }

    if (!isPreviewing) {
      const previewRows = getScaleRows(rootNote, scale, previewOctave);
      auditionMidi(previewRows[7].midi, nextId);
    }
  };

  const applyPreset = (presetIdx: number) => {
    const preset = MELODY_PRESETS[presetIdx];
    setPatternName(preset.name);
    setInstrumentId(preset.instrumentId);
    setRootNote(preset.rootNote);
    setScale(preset.scale);
    setOctave(preset.octave);
    setNoteHold(preset.noteHold);
    setGrid(preset.grid.map((r) => [...r]));
  };

  const handleSurprise = () => {
    const instMeta = MELODY_INSTRUMENTS.find((i) => i.id === instrumentId);
    setGrid(generateSurpriseMelody(instrumentId, 16));
    setPatternName(`Lucky ${instMeta?.shortName ?? 'Melody'}`);
  };

  const handleClear = () => {
    const instMeta = MELODY_INSTRUMENTS.find((i) => i.id === instrumentId);
    setGrid(createEmptyMelodyGrid(8, 16));
    setPatternName(`Custom ${instMeta?.shortName ?? 'Melody'}`);
  };

  const handleDrop = () => {
    setIsPreviewing(false);
    const instMeta = MELODY_INSTRUMENTS.find((i) => i.id === instrumentId);
    const pattern: MelodyPattern = {
      steps: 16,
      bpmRendered: bpm,
      name: patternName.trim() || `${instMeta?.name ?? 'Melody'} Loop`,
      instrumentId,
      rootNote,
      scale,
      octave,
      noteHold,
      grid: grid.map((r) => [...r]),
    };
    onDropMelody(
      pattern,
      barsCount,
      editingClip ? { trackId: editingClip.trackId, clipId: editingClip.clipId } : undefined
    );
  };

  const hasAnyNotes = grid.some((row) => row.some(Boolean));

  return (
    <div className="h-full flex flex-col gap-1.5 px-3 py-2 bg-[#0c1021] select-none">
      {/* Row 1: Preview + Musical Presets + Surprise + Drop Button */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setIsPreviewing((p) => !p)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl font-bold text-xs transition cursor-pointer ${
              isPreviewing
                ? 'bg-lime-400 text-slate-950 shadow-[0_0_16px_rgba(57,255,20,0.6)]'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_0_14px_rgba(255,184,0,0.45)]'
            }`}
          >
            {isPreviewing ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isPreviewing ? 'Stop' : 'Test Melody'}</span>
          </button>

          <div className="h-4 w-[1px] bg-slate-800 mx-0.5 hidden sm:block" />

          {/* Fun Preset Buttons */}
          {MELODY_PRESETS.map((preset, idx) => (
            <button
              key={preset.id}
              onClick={() => applyPreset(idx)}
              title={`Load "${preset.name}" preset`}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                patternName === preset.name
                  ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                  : 'bg-[#141a33] border-slate-700/80 text-slate-300 hover:border-amber-400/50 hover:text-white'
              }`}
            >
              {preset.emoji} {preset.shortName}
            </button>
          ))}

          <button
            onClick={handleSurprise}
            title="Create a surprise melody or chord pattern!"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-purple-500/20 border border-purple-400/50 text-purple-200 hover:bg-purple-500/30 transition cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>Surprise!</span>
          </button>

          <button
            onClick={handleClear}
            title="Clear all notes"
            className="p-1 rounded-lg bg-[#141a33] border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-400/50 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Bars Length + Drop / Update */}
        <div className="flex items-center gap-1.5">
          {!editingClip && (
            <div className="hidden md:flex items-center gap-1 bg-[#141a33] px-2 py-0.5 rounded-lg border border-slate-700 text-[11px]">
              <span className="text-slate-400 font-semibold">Length:</span>
              {[1, 2, 4].map((b) => (
                <button
                  key={b}
                  onClick={() => setBarsCount(b)}
                  className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                    barsCount === b
                      ? 'bg-amber-400 text-slate-950'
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
              className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          )}

          <button
            onClick={handleDrop}
            disabled={!hasAnyNotes}
            title={hasAnyNotes ? 'Add this melody loop to the active track' : 'Click some note pads first!'}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 hover:brightness-110 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-black text-xs shadow-[0_0_16px_rgba(255,184,0,0.35)] transition cursor-pointer"
          >
            {editingClip ? <Sparkles className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
            <span>{editingClip ? 'Update Melody' : 'Drop Melody on Track'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Instrument Picker + Key / Scale / Octave / Note Hold */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        {/* Instrument Pills */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {MELODY_INSTRUMENTS.map((inst) => {
            const active = instrumentId === inst.id;
            return (
              <button
                key={inst.id}
                onClick={() => handleSelectInstrument(inst.id)}
                style={
                  active
                    ? {
                        borderColor: inst.color,
                        backgroundColor: `${inst.color}26`,
                        boxShadow: `0 0 10px ${inst.color}44`,
                      }
                    : undefined
                }
                className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer shrink-0 ${
                  active
                    ? 'text-white'
                    : 'bg-[#12172d] border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                }`}
                title={`Switch sound to ${inst.name}`}
              >
                {inst.emoji} {inst.shortName}
              </button>
            );
          })}
        </div>

        {/* Scale, Key, Octave, Note Length */}
        <div className="flex items-center gap-1.5 text-[11px]">
          {/* Root Key */}
          <label className="flex items-center gap-1 bg-[#141a33] px-1.5 py-0.5 rounded-lg border border-slate-700/80">
            <span className="text-slate-400 font-bold">Key</span>
            <select
              value={rootNote}
              onChange={(e) => setRootNote(Number(e.target.value))}
              className="bg-transparent text-cyan-200 font-extrabold outline-none cursor-pointer"
            >
              {NOTE_NAMES.map((n, i) => (
                <option key={n} value={i} className="bg-[#0e1326] text-white">
                  {n}
                </option>
              ))}
            </select>
          </label>

          {/* Scale Lock */}
          <label
            className="flex items-center gap-1 bg-[#141a33] px-1.5 py-0.5 rounded-lg border border-slate-700/80"
            title="All notes stay in key so everything sounds great together!"
          >
            <span className="text-slate-400 font-bold">Scale</span>
            <select
              value={scale}
              onChange={(e) => setScale(e.target.value as MusicalScaleId)}
              className="bg-transparent text-amber-200 font-extrabold outline-none cursor-pointer"
            >
              {MUSICAL_SCALES.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0e1326] text-white">
                  {s.label} ({s.mood})
                </option>
              ))}
            </select>
          </label>

          {/* Octave Switcher */}
          <div className="flex items-center gap-0.5 bg-[#141a33] px-1.5 py-0.5 rounded-lg border border-slate-700/80">
            <button
              onClick={() => setOctave((o) => Math.max(2, o - 1))}
              className="text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Lower Octave"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num font-bold text-cyan-200 px-0.5">Oct {octave}</span>
            <button
              onClick={() => setOctave((o) => Math.min(6, o + 1))}
              className="text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Higher Octave"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Note Hold / Feel */}
          <div
            className="hidden lg:flex items-center gap-0.5 bg-[#141a33] px-1 py-0.5 rounded-lg border border-slate-700/80"
            title="How long each note rings out"
          >
            {(
              [
                { id: 'short', label: 'Short' },
                { id: 'normal', label: 'Med' },
                { id: 'smooth', label: 'Long' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setNoteHold(opt.id)}
                className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                  noteHold === opt.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 8-Note x 16-Step Neon Melody Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col justify-between gap-[3px]">
        {rows.map((row) => (
          <div key={row.rowIndex} className="flex items-center gap-1.5 flex-1 min-h-[18px]">
            {/* Pitch label button (click to hear note) */}
            <button
              onClick={() => auditionMidi(row.midi)}
              style={{
                borderLeftColor: row.color,
              }}
              className={`w-16 sm:w-20 shrink-0 h-full px-2 rounded-md border border-l-[3px] flex items-center justify-between text-left transition cursor-pointer ${
                row.isRoot
                  ? 'bg-[#1a2344] border-slate-600 text-white'
                  : 'bg-[#131830] hover:bg-[#1c2548] border-slate-700/80 text-slate-200'
              }`}
              title={`Click to hear ${row.label}${row.isRoot ? ' (Root note)' : ''}`}
            >
              <span className="font-mono-num text-[11px] font-extrabold leading-none">
                {row.label}
              </span>
              {row.isRoot && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                  title="Root note"
                />
              )}
            </button>

            {/* 16 Step Pads (click or click-drag to paint!) */}
            <div className="flex-1 h-full grid grid-cols-16 gap-1">
              {Array.from({ length: 16 }).map((_, stepIdx) => {
                const isOn = grid[row.rowIndex]?.[stepIdx] ?? false;
                const isCurrent = activeStep === stepIdx;
                const isAltGroup = Math.floor(stepIdx / 4) % 2 === 1;

                return (
                  <button
                    key={stepIdx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleCellMouseDown(row.rowIndex, stepIdx);
                    }}
                    onMouseEnter={() => handleCellMouseEnter(row.rowIndex, stepIdx)}
                    style={
                      isOn
                        ? {
                            backgroundColor: row.color,
                            boxShadow: `0 0 10px ${row.color}99`,
                          }
                        : undefined
                    }
                    className={`h-full rounded border transition-all cursor-pointer ${
                      isOn
                        ? 'border-white/75 scale-[1.03]'
                        : row.isRoot
                          ? isAltGroup
                            ? 'bg-[#1b2447] border-slate-600/70 hover:border-slate-400'
                            : 'bg-[#151d3b] border-slate-700/70 hover:border-slate-500'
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

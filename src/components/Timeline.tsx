import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Magnet,
  ZoomIn,
  ZoomOut,
  Copy,
  Scissors,
  Trash2,
  Repeat,
  Drum,
  Music,
  RotateCcw,
} from 'lucide-react';
import type { AudioAsset, Clip, Project, Track } from '../types/studio';
import { beatsToSeconds } from '../types/studio';
import { clampClipFadePair, normalizeFades } from '../audio/clipEnvelope';
import { TrackHeader } from './TrackHeader';
import { ClipBlock, type ClipDragMode } from './ClipBlock';

interface TimelineProps {
  project: Project;
  assets: Map<string, AudioAsset>;
  currentBeat: number;
  selectedTrackId: string;
  selectedClip: { trackId: string; clipId: string } | null;
  snapEnabled: boolean;
  pixelsPerBeat: number;
  onToggleSnap: () => void;
  onChangeZoom: (ppb: number) => void;
  onSeek: (beat: number) => void;
  onUpdateLoopRange: (startBeat: number, endBeat: number) => void;
  onSelectTrack: (trackId: string) => void;
  onSelectClip: (sel: { trackId: string; clipId: string } | null) => void;
  onUpdateTrack: (trackId: string, patch: Partial<Track>) => void;
  onAddTrack: () => void;
  onDeleteTrack: (trackId: string) => void;
  onOpenFxForTrack: (trackId: string) => void;
  onMoveClip: (
    fromTrackId: string,
    toTrackId: string,
    clipId: string,
    newStartBeat: number
  ) => void;
  onResizeClip: (trackId: string, clipId: string, newDurationBeats: number) => void;
  onUpdateClipFades: (
    trackId: string,
    clipId: string,
    fadeInBeats: number,
    fadeOutBeats: number,
    recordUndo?: boolean
  ) => void;
  onRecordUndoSnapshot: () => void;
  onCommitClipChange: () => void;
  onDuplicateClip: (trackId: string, clipId: string) => void;
  onSplitClipAtPlayhead: (trackId: string, clipId: string) => void;
  onToggleClipLoop: (trackId: string, clipId: string) => void;
  onDeleteClip: (trackId: string, clipId: string) => void;
  onEditDrumClip: (trackId: string, clip: Clip) => void;
  onEditMelodyClip: (trackId: string, clip: Clip) => void;
  onDropAudioFiles: (files: FileList, trackId: string, dropBeat: number) => void;
  onTriggerImportAudio: () => void;
}

const TRACK_ROW_HEIGHT = 92;

export const Timeline: React.FC<TimelineProps> = ({
  project,
  assets,
  currentBeat,
  selectedTrackId,
  selectedClip,
  snapEnabled,
  pixelsPerBeat,
  onToggleSnap,
  onChangeZoom,
  onSeek,
  onUpdateLoopRange,
  onSelectTrack,
  onSelectClip,
  onUpdateTrack,
  onAddTrack,
  onDeleteTrack,
  onOpenFxForTrack,
  onMoveClip,
  onResizeClip,
  onUpdateClipFades,
  onRecordUndoSnapshot,
  onCommitClipChange,
  onDuplicateClip,
  onSplitClipAtPlayhead,
  onToggleClipLoop,
  onDeleteClip,
  onEditDrumClip,
  onEditMelodyClip,
  onDropAudioFiles,
  onTriggerImportAudio,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const fadeBtnRef = useRef<HTMLButtonElement | null>(null);
  const fadePopoverRef = useRef<HTMLDivElement | null>(null);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [fadePopoverOpen, setFadePopoverOpen] = useState(false);
  const [fadePopoverLeft, setFadePopoverLeft] = useState(260);

  // Close fade popover when selection clears or clicking outside
  useEffect(() => {
    if (!selectedClip) {
      setFadePopoverOpen(false);
    }
  }, [selectedClip]);

  useEffect(() => {
    if (!fadePopoverOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        fadePopoverRef.current?.contains(target) ||
        fadeBtnRef.current?.contains(target)
      ) {
        return;
      }
      setFadePopoverOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFadePopoverOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [fadePopoverOpen]);

  const totalWidthPx = project.totalBeats * pixelsPerBeat;
  const totalBars = Math.ceil(project.totalBeats / 4);

  const snapValue = (beat: number) => {
    if (!snapEnabled) return Math.max(0, Math.round(beat * 16) / 16);
    // Snap to nearest half-beat (or full beat when zoomed out)
    const step = pixelsPerBeat < 26 ? 1 : 0.5;
    return Math.max(0, Math.round(beat / step) * step);
  };

  // Ruler click-to-seek
  const handleRulerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const beat = Math.max(0, Math.min(project.totalBeats, x / pixelsPerBeat));
    onSeek(snapEnabled ? Math.round(beat * 2) / 2 : beat);
  };

  // Loop bar right-handle drag
  const handleLoopEdgeDrag = (e: React.MouseEvent, edge: 'start' | 'end') => {
    e.stopPropagation();
    const startX = e.clientX;
    const origStart = project.loopStartBeat;
    const origEnd = project.loopEndBeat;

    const onMove = (ev: MouseEvent) => {
      const deltaBeats = (ev.clientX - startX) / pixelsPerBeat;
      if (edge === 'start') {
        const next = Math.max(0, Math.min(origEnd - 4, Math.round((origStart + deltaBeats) / 4) * 4));
        onUpdateLoopRange(next, origEnd);
      } else {
        const next = Math.max(
          origStart + 4,
          Math.min(project.totalBeats, Math.round((origEnd + deltaBeats) / 4) * 4)
        );
        onUpdateLoopRange(origStart, next);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Clip move / resize / fade drag handler
  const handleClipDragStart = (
    e: React.MouseEvent,
    trackIndex: number,
    trackId: string,
    clip: Clip,
    mode: ClipDragMode
  ) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const origStartBeat = clip.startBeat;
    const origDuration = clip.durationBeats;
    const origFadeIn = clip.fadeInBeats ?? 0;
    const origFadeOut = clip.fadeOutBeats ?? 0;
    let currentTrackId = trackId;
    let didMove = false;

    const snapFade = (beats: number) => {
      if (!snapEnabled) return Math.max(0, Math.round(beats * 16) / 16);
      const step = pixelsPerBeat < 24 ? 0.5 : 0.25;
      return Math.max(0, Math.round(beats / step) * step);
    };

    const onMove = (ev: MouseEvent) => {
      const deltaBeats = (ev.clientX - startX) / pixelsPerBeat;
      if (!didMove && (Math.abs(ev.clientX - startX) > 2 || Math.abs(ev.clientY - startY) > 2)) {
        didMove = true;
        onRecordUndoSnapshot();
      }
      if (!didMove) return;

      if (mode === 'move') {
        const newStart = snapValue(origStartBeat + deltaBeats);
        const rowDelta = Math.round((ev.clientY - startY) / TRACK_ROW_HEIGHT);
        const targetIdx = Math.max(
          0,
          Math.min(project.tracks.length - 1, trackIndex + rowDelta)
        );
        const targetTrackId = project.tracks[targetIdx].id;
        onMoveClip(currentTrackId, targetTrackId, clip.id, newStart);
        currentTrackId = targetTrackId;
      } else if (mode === 'resize-right') {
        const rawDur = origDuration + deltaBeats;
        const minDur = 0.5;
        const maxDur = clip.loopable
          ? project.totalBeats - clip.startBeat
          : Math.min(
              project.totalBeats - clip.startBeat,
              Math.max(minDur, (clip.sourceDurationSeconds * project.bpm) / 60)
            );
        const snapped = Math.max(minDur, Math.min(maxDur, snapValue(rawDur)));
        onResizeClip(trackId, clip.id, snapped);
      } else if (mode === 'fade-in') {
        const rawIn = snapFade(origFadeIn + deltaBeats);
        const clamped = clampClipFadePair(origDuration, rawIn, origFadeOut, 'in');
        onUpdateClipFades(trackId, clip.id, clamped.fadeInBeats, clamped.fadeOutBeats, false);
      } else if (mode === 'fade-out') {
        const rawOut = snapFade(origFadeOut - deltaBeats);
        const clamped = clampClipFadePair(origDuration, origFadeIn, rawOut, 'out');
        onUpdateClipFades(trackId, clip.id, clamped.fadeInBeats, clamped.fadeOutBeats, false);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (didMove) {
        onCommitClipChange();
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Resolve currently selected clip object for quick toolbar
  let activeClipObj: { track: Track; clip: Clip } | null = null;
  if (selectedClip) {
    const tr = project.tracks.find((t) => t.id === selectedClip.trackId);
    const cl = tr?.clips.find((c) => c.id === selectedClip.clipId);
    if (tr && cl) activeClipObj = { track: tr, clip: cl };
  }

  const canSplitActive =
    activeClipObj !== null &&
    currentBeat > activeClipObj.clip.startBeat + 0.25 &&
    currentBeat < activeClipObj.clip.startBeat + activeClipObj.clip.durationBeats - 0.25;

  const activeClipFades = activeClipObj
    ? normalizeFades(
        activeClipObj.clip.durationBeats,
        activeClipObj.clip.fadeInBeats,
        activeClipObj.clip.fadeOutBeats
      )
    : { fadeIn: 0, fadeOut: 0 };

  const hasActiveClipFades = activeClipFades.fadeIn > 0 || activeClipFades.fadeOut > 0;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#080b16]">
      {/* SUB-TOOLBAR: Add Track, Import MP3/WAV, Selected Clip Tools, Snap & Zoom */}
      <div className="h-11 px-3 bg-[#0d1124] border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0 relative">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            onClick={onAddTrack}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Track</span>
          </button>

          <button
            onClick={onTriggerImportAudio}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/50 text-purple-200 text-xs font-bold transition cursor-pointer shrink-0"
            title="Import MP3 or WAV audio file (or drag & drop onto any track!)"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import MP3 / WAV</span>
          </button>

          {/* Contextual Clip Quick Actions (appears when a clip is selected) */}
          {activeClipObj && (
            <>
              <div className="h-5 w-[1px] bg-slate-700 mx-1 shrink-0" />
              <div className="flex items-center gap-1 bg-[#141a35] px-2 py-1 rounded-lg border border-slate-700/80 shrink-0">
                <span className="text-[11px] font-bold text-slate-300 mr-1 max-w-[110px] truncate">
                  {activeClipObj.clip.name}
                </span>

                {activeClipObj.clip.drumPattern && (
                  <button
                    onClick={() => onEditDrumClip(activeClipObj!.track.id, activeClipObj!.clip)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-400/20 hover:bg-cyan-400/35 text-cyan-200 text-[11px] font-bold cursor-pointer"
                    title="Edit this beat in the Beat Maker"
                  >
                    <Drum className="w-3 h-3" />
                    <span>Edit Beat</span>
                  </button>
                )}

                {activeClipObj.clip.melodyPattern && (
                  <button
                    onClick={() => onEditMelodyClip(activeClipObj!.track.id, activeClipObj!.clip)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400/35 text-amber-200 text-[11px] font-bold cursor-pointer"
                    title="Edit this melody in the Melody Maker"
                  >
                    <Music className="w-3 h-3" />
                    <span>Edit Melody</span>
                  </button>
                )}

                <button
                  onClick={() => onDuplicateClip(activeClipObj!.track.id, activeClipObj!.clip.id)}
                  className="p-1 rounded hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title="Duplicate Clip"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => onSplitClipAtPlayhead(activeClipObj!.track.id, activeClipObj!.clip.id)}
                  disabled={!canSplitActive}
                  className="p-1 rounded hover:bg-slate-700 text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  title={
                    canSplitActive
                      ? 'Split Clip at Playhead'
                      : 'Move playhead inside this clip to split it'
                  }
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => onToggleClipLoop(activeClipObj!.track.id, activeClipObj!.clip.id)}
                  className={`p-1 rounded cursor-pointer ${
                    activeClipObj.clip.loopable
                      ? 'bg-cyan-400/25 text-cyan-300'
                      : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                  }`}
                  title={
                    activeClipObj.clip.loopable
                      ? 'Looping ON (drag right edge to repeat!)'
                      : 'Enable Looping on this clip'
                  }
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>

                {/* Clip Fade In / Fade Out Popover Trigger */}
                <button
                  ref={fadeBtnRef}
                  onClick={() => {
                    if (fadeBtnRef.current) {
                      const rect = fadeBtnRef.current.getBoundingClientRect();
                      const maxLeft = Math.max(12, window.innerWidth - 336);
                      setFadePopoverLeft(Math.max(12, Math.min(maxLeft, rect.left - 80)));
                    }
                    setFadePopoverOpen((o) => !o);
                  }}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                    fadePopoverOpen || hasActiveClipFades
                      ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50 shadow-[0_0_10px_rgba(255,43,214,0.28)]'
                      : 'text-slate-300 hover:bg-slate-700 hover:text-white border border-transparent'
                  }`}
                  title="Add Fade In / Fade Out effect to this clip"
                >
                  <svg viewBox="0 0 16 12" className="w-3.5 h-3 shrink-0" fill="none">
                    <path
                      d="M1 10.5C3.2 10.5 4.2 1.5 6.5 1.5H9.5C11.8 1.5 12.8 10.5 15 10.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>
                    {hasActiveClipFades
                      ? `Fade ${activeClipFades.fadeIn > 0 ? `↗${Math.round(activeClipFades.fadeIn * 4) / 4}b` : ''}${
                          activeClipFades.fadeIn > 0 && activeClipFades.fadeOut > 0 ? ' ' : ''
                        }${activeClipFades.fadeOut > 0 ? `↘${Math.round(activeClipFades.fadeOut * 4) / 4}b` : ''}`
                      : 'Fade'}
                  </span>
                </button>

                <button
                  onClick={() => onDeleteClip(activeClipObj!.track.id, activeClipObj!.clip.id)}
                  className="p-1 rounded hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                  title="Delete Clip (Delete / Backspace)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right: Snap & Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onToggleSnap}
            title="Snap clips to beat grid"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
              snapEnabled
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
                : 'bg-[#141a33] border-slate-700 text-slate-400'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div className="flex items-center gap-1 bg-[#12172d] px-2 py-1 rounded-lg border border-slate-800">
            <button
              onClick={() => onChangeZoom(Math.max(18, pixelsPerBeat - 6))}
              className="text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={18}
              max={64}
              value={pixelsPerBeat}
              onChange={(e) => onChangeZoom(parseInt(e.target.value, 10))}
              className="cyber-slider w-16 hidden sm:block"
            />
            <button
              onClick={() => onChangeZoom(Math.min(64, pixelsPerBeat + 6))}
              className="text-slate-400 hover:text-cyan-300 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* FLOATING CLIP FADE IN / FADE OUT POPOVER */}
        {fadePopoverOpen && activeClipObj && (
          <div
            ref={fadePopoverRef}
            style={{ left: `${fadePopoverLeft}px` }}
            onMouseDown={(e) => e.stopPropagation()}
            className="fixed top-[104px] z-50 w-[320px] rounded-2xl bg-[#11172f]/98 backdrop-blur-md border border-fuchsia-400/50 shadow-[0_12px_36px_rgba(0,0,0,0.65),0_0_24px_rgba(255,43,214,0.22)] p-3.5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-fuchsia-300">
                  Clip Fade In &amp; Fade Out
                </div>
                <div className="text-xs font-bold text-slate-300 truncate">
                  {activeClipObj.clip.name}
                </div>
              </div>
              <button
                onClick={() =>
                  onUpdateClipFades(activeClipObj!.track.id, activeClipObj!.clip.id, 0, 0, true)
                }
                disabled={!hasActiveClipFades}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1a2244] hover:bg-[#24305d] border border-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-35 cursor-pointer transition shrink-0"
                title="Clear fades on this clip"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Fade In Control */}
            <div className="bg-[#0b1022] rounded-xl p-2.5 border border-slate-800/90 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-cyan-300 flex items-center gap-1.5">
                  <span>↗</span> Fade In
                </span>
                <span className="font-mono-num text-[11px] font-bold text-slate-200">
                  {activeClipFades.fadeIn > 0
                    ? `${activeClipFades.fadeIn.toFixed(2).replace(/\.?0+$/, '')} beats (${beatsToSeconds(activeClipFades.fadeIn, project.bpm).toFixed(1)}s)`
                    : 'Off'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={activeClipObj.clip.durationBeats}
                step={0.25}
                value={activeClipFades.fadeIn}
                onMouseDown={onRecordUndoSnapshot}
                onTouchStart={onRecordUndoSnapshot}
                onChange={(e) => {
                  const nextIn = parseFloat(e.target.value);
                  const clamped = clampClipFadePair(
                    activeClipObj!.clip.durationBeats,
                    nextIn,
                    activeClipFades.fadeOut,
                    'in'
                  );
                  onUpdateClipFades(
                    activeClipObj!.track.id,
                    activeClipObj!.clip.id,
                    clamped.fadeInBeats,
                    clamped.fadeOutBeats,
                    false
                  );
                }}
                onMouseUp={onCommitClipChange}
                onTouchEnd={onCommitClipChange}
                onKeyUp={onCommitClipChange}
                className="cyber-slider w-full"
              />
              <div className="flex items-center gap-1">
                {[
                  { label: 'Off', val: 0 },
                  { label: '1b', val: 1 },
                  { label: '2b', val: 2 },
                  { label: '4b', val: 4 },
                  { label: 'Half', val: Math.round((activeClipObj.clip.durationBeats / 2) * 4) / 4 },
                ].map((preset) => {
                  const targetVal = Math.min(activeClipObj!.clip.durationBeats, preset.val);
                  const isActive = Math.abs(activeClipFades.fadeIn - targetVal) < 0.05;
                  return (
                    <button
                      key={preset.label}
                      onClick={() => {
                        const clamped = clampClipFadePair(
                          activeClipObj!.clip.durationBeats,
                          targetVal,
                          activeClipFades.fadeOut,
                          'in'
                        );
                        onUpdateClipFades(
                          activeClipObj!.track.id,
                          activeClipObj!.clip.id,
                          clamped.fadeInBeats,
                          clamped.fadeOutBeats,
                          true
                        );
                      }}
                      className={`flex-1 py-0.5 rounded-md text-[10px] font-extrabold border transition cursor-pointer ${
                        isActive
                          ? 'bg-cyan-400/25 border-cyan-400 text-cyan-200'
                          : 'bg-[#131a35] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fade Out Control */}
            <div className="bg-[#0b1022] rounded-xl p-2.5 border border-slate-800/90 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-fuchsia-300 flex items-center gap-1.5">
                  <span>↘</span> Fade Out
                </span>
                <span className="font-mono-num text-[11px] font-bold text-slate-200">
                  {activeClipFades.fadeOut > 0
                    ? `${activeClipFades.fadeOut.toFixed(2).replace(/\.?0+$/, '')} beats (${beatsToSeconds(activeClipFades.fadeOut, project.bpm).toFixed(1)}s)`
                    : 'Off'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={activeClipObj.clip.durationBeats}
                step={0.25}
                value={activeClipFades.fadeOut}
                onMouseDown={onRecordUndoSnapshot}
                onTouchStart={onRecordUndoSnapshot}
                onChange={(e) => {
                  const nextOut = parseFloat(e.target.value);
                  const clamped = clampClipFadePair(
                    activeClipObj!.clip.durationBeats,
                    activeClipFades.fadeIn,
                    nextOut,
                    'out'
                  );
                  onUpdateClipFades(
                    activeClipObj!.track.id,
                    activeClipObj!.clip.id,
                    clamped.fadeInBeats,
                    clamped.fadeOutBeats,
                    false
                  );
                }}
                onMouseUp={onCommitClipChange}
                onTouchEnd={onCommitClipChange}
                onKeyUp={onCommitClipChange}
                className="cyber-slider w-full"
              />
              <div className="flex items-center gap-1">
                {[
                  { label: 'Off', val: 0 },
                  { label: '1b', val: 1 },
                  { label: '2b', val: 2 },
                  { label: '4b', val: 4 },
                  { label: 'Half', val: Math.round((activeClipObj.clip.durationBeats / 2) * 4) / 4 },
                ].map((preset) => {
                  const targetVal = Math.min(activeClipObj!.clip.durationBeats, preset.val);
                  const isActive = Math.abs(activeClipFades.fadeOut - targetVal) < 0.05;
                  return (
                    <button
                      key={preset.label}
                      onClick={() => {
                        const clamped = clampClipFadePair(
                          activeClipObj!.clip.durationBeats,
                          activeClipFades.fadeIn,
                          targetVal,
                          'out'
                        );
                        onUpdateClipFades(
                          activeClipObj!.track.id,
                          activeClipObj!.clip.id,
                          clamped.fadeInBeats,
                          clamped.fadeOutBeats,
                          true
                        );
                      }}
                      className={`flex-1 py-0.5 rounded-md text-[10px] font-extrabold border transition cursor-pointer ${
                        isActive
                          ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200'
                          : 'bg-[#131a35] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Smooth Both Button + Tip */}
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => {
                  const smoothBeats = Math.min(
                    2,
                    Math.max(0.25, Math.round((activeClipObj!.clip.durationBeats / 4) * 4) / 4)
                  );
                  const clamped = clampClipFadePair(
                    activeClipObj!.clip.durationBeats,
                    smoothBeats,
                    smoothBeats,
                    'both'
                  );
                  onUpdateClipFades(
                    activeClipObj!.track.id,
                    activeClipObj!.clip.id,
                    clamped.fadeInBeats,
                    clamped.fadeOutBeats,
                    true
                  );
                }}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 hover:from-cyan-500/30 hover:to-fuchsia-500/30 border border-cyan-400/40 text-xs font-extrabold text-cyan-100 cursor-pointer transition"
              >
                ✨ Smooth Fade In &amp; Out
              </button>
            </div>
            <div className="text-[10px] text-slate-400 text-center">
              Tip: Drag the white dots on any clip&apos;s top corners to sculpt fades directly!
            </div>
          </div>
        )}
      </div>

      {/* MAIN TRACKS + TIMELINE GRID */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Fixed Track Headers Column */}
        <div className="w-[215px] sm:w-[235px] shrink-0 bg-[#0d1123] border-r border-slate-800 flex flex-col">
          {/* Corner Ruler Label */}
          <div className="h-9 px-3 border-b border-slate-800 flex items-center justify-between text-[10px] font-extrabold tracking-widest text-slate-400 uppercase bg-[#0a0e1d] shrink-0">
            <span>Tracks ({project.tracks.length})</span>
            <span className="text-cyan-400/70">4/4 Grid</span>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            {project.tracks.map((track) => (
              <TrackHeader
                key={track.id}
                track={track}
                isSelected={track.id === selectedTrackId}
                canDelete={project.tracks.length > 1}
                onSelect={() => onSelectTrack(track.id)}
                onUpdate={(patch) => onUpdateTrack(track.id, patch)}
                onOpenFx={() => onOpenFxForTrack(track.id)}
                onDelete={() => onDeleteTrack(track.id)}
              />
            ))}

            {/* Hint footer under tracks */}
            <div className="p-3 text-[11px] text-slate-500 text-center">
              Tip: Drag MP3/WAV files straight onto any track!
            </div>
          </div>
        </div>

        {/* Right Scrollable Timeline Grid */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-auto relative bg-[#080b16]"
          onMouseDown={() => onSelectClip(null)}
        >
          <div style={{ width: `${totalWidthPx}px` }} className="relative min-h-full">
            {/* TOP BAR RULER (Sticky) */}
            <div
              onMouseDown={handleRulerMouseDown}
              className="h-9 sticky top-0 z-30 bg-[#0b1022] border-b border-slate-800 cursor-pointer select-none relative"
            >
              {/* Loop Region Highlight Bar */}
              {project.loopEnabled && (
                <div
                  style={{
                    left: `${project.loopStartBeat * pixelsPerBeat}px`,
                    width: `${Math.max(16, (project.loopEndBeat - project.loopStartBeat) * pixelsPerBeat)}px`,
                  }}
                  className="absolute top-0 h-3 bg-cyan-400/35 border-b-2 border-cyan-300 shadow-[0_0_12px_rgba(0,245,255,0.45)] flex items-center justify-between"
                >
                  <div
                    onMouseDown={(e) => handleLoopEdgeDrag(e, 'start')}
                    className="w-2.5 h-full bg-cyan-300 cursor-ew-resize rounded-r"
                    title="Drag to adjust loop start"
                  />
                  <span className="text-[8px] font-black tracking-widest text-cyan-100 uppercase pointer-events-none">
                    LOOP
                  </span>
                  <div
                    onMouseDown={(e) => handleLoopEdgeDrag(e, 'end')}
                    className="w-2.5 h-full bg-cyan-300 cursor-ew-resize rounded-l"
                    title="Drag to adjust loop end"
                  />
                </div>
              )}

              {/* Bar Numbers & Beat Ticks */}
              {Array.from({ length: totalBars }).map((_, barIdx) => {
                const left = barIdx * 4 * pixelsPerBeat;
                return (
                  <div
                    key={barIdx}
                    style={{ left: `${left}px`, width: `${4 * pixelsPerBeat}px` }}
                    className="absolute top-0 bottom-0 border-l border-slate-700/90 flex items-end pb-1 pl-1.5"
                  >
                    <span className="font-mono-num text-[11px] font-bold text-slate-300">
                      {barIdx + 1}
                    </span>
                    {/* Sub-beat ticks */}
                    {[1, 2, 3].map((b) => (
                      <div
                        key={b}
                        style={{ left: `${b * pixelsPerBeat}px` }}
                        className="absolute bottom-0 h-2 w-[1px] bg-slate-800"
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {/* TRACK LANES */}
            <div className="relative">
              {/* Background Vertical Grid Lines */}
              <div className="absolute inset-0 pointer-events-none">
                {Array.from({ length: project.totalBeats }).map((_, beatIdx) => {
                  const isBar = beatIdx % 4 === 0;
                  return (
                    <div
                      key={beatIdx}
                      style={{ left: `${beatIdx * pixelsPerBeat}px` }}
                      className={`absolute top-0 bottom-0 w-[1px] ${
                        isBar ? 'bg-slate-800/90' : 'bg-slate-900/80'
                      }`}
                    />
                  );
                })}
              </div>

              {project.tracks.map((track, trackIdx) => {
                const isDragOver = dragOverTrackId === track.id;
                const isSelected = track.id === selectedTrackId;

                return (
                  <div
                    key={track.id}
                    onMouseDown={() => onSelectTrack(track.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverTrackId(track.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTrackId === track.id) setDragOverTrackId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverTrackId(null);
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = e.clientX - rect.left;
                        const beat = snapValue(x / pixelsPerBeat);
                        onDropAudioFiles(e.dataTransfer.files, track.id, beat);
                      }
                    }}
                    className={`h-[92px] border-b border-slate-800/80 relative transition-colors ${
                      isDragOver
                        ? 'bg-cyan-500/15 ring-2 ring-inset ring-cyan-400'
                        : isSelected
                          ? 'bg-[#0d1328]/70'
                          : 'bg-transparent'
                    }`}
                  >
                    {track.clips.length === 0 && isSelected && (
                      <div className="absolute inset-0 flex items-center pl-4 pointer-events-none">
                        <span className="text-xs font-medium text-slate-600">
                          Drop a Loop, make a Beat or Melody, record Mic/Synth, or drag an MP3/WAV here
                        </span>
                      </div>
                    )}

                    {track.clips.map((clip) => (
                      <ClipBlock
                        key={clip.id}
                        clip={clip}
                        asset={assets.get(clip.audioAssetId)}
                        color={track.color}
                        bpm={project.bpm}
                        pixelsPerBeat={pixelsPerBeat}
                        isSelected={
                          selectedClip?.trackId === track.id && selectedClip?.clipId === clip.id
                        }
                        onSelect={() => {
                          onSelectTrack(track.id);
                          onSelectClip({ trackId: track.id, clipId: clip.id });
                        }}
                        onDragStart={(e, mode) =>
                          handleClipDragStart(e, trackIdx, track.id, clip, mode)
                        }
                        onDoubleClick={() => {
                          if (clip.drumPattern) {
                            onEditDrumClip(track.id, clip);
                          } else if (clip.melodyPattern) {
                            onEditMelodyClip(track.id, clip);
                          }
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {/* GLOWING PLAYHEAD NEEDLE */}
            <div
              style={{ transform: `translateX(${currentBeat * pixelsPerBeat}px)` }}
              className="absolute top-0 bottom-0 left-0 w-[2px] bg-cyan-300 shadow-[0_0_12px_rgba(0,245,255,0.95)] pointer-events-none z-40 will-change-transform"
            >
              <div className="w-3.5 h-3.5 -ml-[6px] -mt-0.5 bg-cyan-300 rotate-45 rounded-[2px] shadow-[0_0_10px_rgba(0,245,255,0.9)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

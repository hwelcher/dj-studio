import React, { useState } from 'react';
import {
  Play,
  Square,
  SkipBack,
  Repeat,
  FolderOpen,
  Save,
  Download,
  Undo2,
  Redo2,
  Volume2,
  Mic,
  Zap,
  Check,
  Minus,
  Plus,
} from 'lucide-react';
import { Visualizer } from './Visualizer';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  isPlaying: boolean;
  isRecording: boolean;
  loopEnabled: boolean;
  currentBeat: number;
  masterVolume: number;
  onChangeMasterVolume: (vol: number) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onRewind: () => void;
  onToggleLoop: () => void;
  onQuickRecord: () => void;
  onSave: () => void;
  saveStatus: 'saved' | 'unsaved' | 'saving';
  onOpenProjects: () => void;
  onOpenExport: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onRenameProject,
  bpm,
  onChangeBpm,
  isPlaying,
  isRecording,
  loopEnabled,
  currentBeat,
  masterVolume,
  onChangeMasterVolume,
  onTogglePlay,
  onStop,
  onRewind,
  onToggleLoop,
  onQuickRecord,
  onSave,
  saveStatus,
  onOpenProjects,
  onOpenExport,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectName);

  const bar = Math.floor(currentBeat / 4) + 1;
  const beatInBar = Math.floor(currentBeat % 4) + 1;
  const totalSec = (currentBeat * 60) / bpm;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const formattedTime = `${mins}:${secs.toString().padStart(2, '0')}`;

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== projectName) {
      onRenameProject(trimmed);
    } else {
      setTitleDraft(projectName);
    }
  };

  return (
    <header className="h-16 px-3 lg:px-4 bg-[#0c1021] border-b border-cyan-500/20 flex items-center justify-between gap-2 shrink-0 z-30">
      {/* LEFT: Brand + Project Title + Projects/Save */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-fuchsia-500 to-purple-600 p-[2px] shadow-[0_0_16px_rgba(0,245,255,0.45)]">
            <div className="w-full h-full rounded-[10px] bg-[#0a0d1c] flex items-center justify-center">
              <Zap className="w-5 h-5 text-cyan-300 fill-cyan-300/30" />
            </div>
          </div>
          <div className="hidden lg:block leading-tight">
            <div className="text-sm font-black tracking-wider bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-lime-300 bg-clip-text text-transparent">
              NEONBEAT
            </div>
            <div className="text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
              DJ Studio
            </div>
          </div>
        </div>

        <div className="h-7 w-[1px] bg-slate-800 hidden lg:block" />

        {/* Editable Project Name */}
        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setTitleDraft(projectName);
                setEditingTitle(false);
              }
            }}
            className="bg-[#151b33] border border-cyan-400 rounded-lg px-2.5 py-1 text-sm font-bold text-white outline-none w-40 sm:w-44"
          />
        ) : (
          <button
            onClick={() => {
              setTitleDraft(projectName);
              setEditingTitle(true);
            }}
            title="Click to rename your song"
            className="px-2.5 py-1 rounded-lg bg-[#12172c] hover:bg-[#1a2240] border border-slate-700/70 hover:border-cyan-400/50 text-sm font-bold text-slate-100 truncate min-w-[115px] max-w-[190px] text-left transition shrink-0"
          >
            {projectName}
          </button>
        )}

        <button
          onClick={onOpenProjects}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141a33] hover:bg-[#1d264a] border border-slate-700/80 hover:border-cyan-400/50 text-xs font-semibold text-slate-200 transition cursor-pointer shrink-0"
          title="New, Open, or Manage Projects"
        >
          <FolderOpen className="w-4 h-4 text-cyan-300" />
          <span className="hidden md:inline">Projects</span>
        </button>

        <button
          onClick={onSave}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer shrink-0 ${
            saveStatus === 'unsaved'
              ? 'bg-amber-500/15 border-amber-400/60 text-amber-200 hover:bg-amber-500/25'
              : 'bg-[#141a33] border-slate-700/80 text-slate-300 hover:bg-[#1d264a]'
          }`}
          title="Save Project (Ctrl+S)"
        >
          {saveStatus === 'saved' ? (
            <Check className="w-4 h-4 text-lime-400" />
          ) : (
            <Save className="w-4 h-4 text-amber-300" />
          )}
          <span className="hidden lg:inline">
            {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save'}
          </span>
        </button>
      </div>

      {/* CENTER: Main DJ Transport Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 bg-[#080b16] px-2.5 py-1.5 rounded-2xl border border-slate-800/90 shadow-inner">
        <button
          onClick={onRewind}
          title="Back to Start"
          className="p-2 rounded-xl text-slate-300 hover:text-cyan-300 hover:bg-slate-800/80 transition cursor-pointer"
        >
          <SkipBack className="w-4 h-4" />
        </button>

        <button
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          className={`flex items-center justify-center w-10 h-10 rounded-xl font-bold transition cursor-pointer ${
            isPlaying
              ? 'bg-lime-400 text-slate-950 shadow-[0_0_20px_rgba(57,255,20,0.65)] scale-105'
              : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_18px_rgba(0,245,255,0.5)]'
          }`}
        >
          {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
        </button>

        <button
          onClick={onStop}
          title="Stop & Reset"
          className="hidden sm:flex p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 transition cursor-pointer"
        >
          <Square className="w-4 h-4" />
        </button>

        <button
          onClick={onQuickRecord}
          title="Record Microphone"
          className={`flex items-center justify-center w-9 h-9 rounded-xl border transition cursor-pointer ${
            isRecording
              ? 'bg-rose-500 border-rose-300 text-white animate-pulse-record'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-400 hover:bg-rose-500/25'
          }`}
        >
          <Mic className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleLoop}
          title="Toggle Loop Repeat"
          className={`p-2 rounded-xl border transition cursor-pointer ${
            loopEnabled
              ? 'bg-cyan-400/20 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(0,245,255,0.35)]'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
          }`}
        >
          <Repeat className="w-4 h-4" />
        </button>

        <div className="h-6 w-[1px] bg-slate-800 mx-0.5 hidden md:block" />

        {/* Bar:Beat + Time Display */}
        <div className="hidden md:flex flex-col items-center justify-center px-2.5 py-0.5 rounded-xl bg-[#0e1429] border border-cyan-500/20 min-w-[78px]">
          <span className="font-mono-num text-xs font-bold text-cyan-300 leading-tight">
            {bar.toString().padStart(2, '0')}:{beatInBar}
          </span>
          <span className="font-mono-num text-[10px] text-slate-400 leading-tight">
            {formattedTime}
          </span>
        </div>

        {/* BPM Control */}
        <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#0e1429] border border-fuchsia-500/25">
          <button
            onClick={() => onChangeBpm(Math.max(60, bpm - 2))}
            className="p-0.5 rounded text-slate-400 hover:text-fuchsia-300 cursor-pointer"
            title="Slower"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <div className="flex flex-col items-center leading-none min-w-[40px]">
            <input
              type="number"
              min={60}
              max={180}
              value={bpm}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) onChangeBpm(Math.max(60, Math.min(180, v)));
              }}
              className="w-10 bg-transparent text-center font-mono-num text-xs font-bold text-fuchsia-300 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">BPM</span>
          </div>
          <button
            onClick={() => onChangeBpm(Math.min(180, bpm + 2))}
            className="p-0.5 rounded text-slate-400 hover:text-fuchsia-300 cursor-pointer"
            title="Faster"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* RIGHT: Visualizer + Undo/Redo + Master Vol + Export MP3 */}
      <div className="flex items-center gap-2 shrink-0">
        <Visualizer isPlaying={isPlaying} />

        <div className="hidden lg:flex items-center gap-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#11162b] border border-slate-800">
          <Volume2 className="w-4 h-4 text-cyan-300" />
          <input
            type="range"
            min={0}
            max={1.15}
            step={0.01}
            value={masterVolume}
            onChange={(e) => onChangeMasterVolume(parseFloat(e.target.value))}
            className="cyber-slider w-16"
            title={`Master Volume: ${Math.round(masterVolume * 100)}%`}
          />
        </div>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-500 hover:brightness-110 text-white font-bold text-xs shadow-[0_0_20px_rgba(255,43,214,0.4)] transition cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Export MP3</span>
        </button>
      </div>
    </header>
  );
};

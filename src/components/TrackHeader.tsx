import React, { useState } from 'react';
import {
  Drum,
  Music,
  Mic,
  Waves,
  Sparkles,
  Trash2,
  AudioLines,
  Zap,
} from 'lucide-react';
import type { Track } from '../types/studio';
import { hasActiveEffects, TRACK_COLOR_ORDER, TRACK_COLORS } from '../types/studio';

interface TrackHeaderProps {
  track: Track;
  isSelected: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Track>) => void;
  onOpenFx: () => void;
  onDelete: () => void;
}

const ICON_MAP = {
  drums: Drum,
  synth: Music,
  mic: Mic,
  audio: AudioLines,
  bass: Waves,
  fx: Zap,
};

export const TrackHeader: React.FC<TrackHeaderProps> = ({
  track,
  isSelected,
  canDelete,
  onSelect,
  onUpdate,
  onOpenFx,
  onDelete,
}) => {
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(track.name);

  const style = TRACK_COLORS[track.color];
  const IconComp = ICON_MAP[track.icon] ?? Music;
  const fxActive = hasActiveEffects(track.effects);

  const cycleColor = (e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = TRACK_COLOR_ORDER.indexOf(track.color);
    const nextColor = TRACK_COLOR_ORDER[(idx + 1) % TRACK_COLOR_ORDER.length];
    onUpdate({ color: nextColor });
  };

  const commitName = () => {
    setEditing(false);
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== track.name) {
      onUpdate({ name: trimmed });
    } else {
      setNameDraft(track.name);
    }
  };

  return (
    <div
      onClick={onSelect}
      className={`h-[92px] px-2.5 py-2 border-b border-slate-800/90 flex flex-col justify-between relative transition cursor-pointer group ${
        isSelected
          ? 'bg-[#151c36]'
          : 'bg-[#0e1326] hover:bg-[#121830]'
      }`}
    >
      {/* Left Neon Strip */}
      <div
        className="absolute left-0 top-1.5 bottom-1.5 w-1.5 rounded-r-full transition-all"
        style={{
          backgroundColor: style.hex,
          boxShadow: isSelected ? `0 0 12px ${style.hex}` : 'none',
        }}
      />

      {/* Row 1: Icon + Name + Delete */}
      <div className="flex items-center justify-between gap-1.5 pl-1.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={cycleColor}
            title="Click to switch track neon color"
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition hover:scale-110 cursor-pointer"
            style={{
              backgroundColor: `${style.hex}24`,
              border: `1px solid ${style.hex}66`,
              color: style.hex,
            }}
          >
            <IconComp className="w-3.5 h-3.5" />
          </button>

          {editing ? (
            <input
              autoFocus
              value={nameDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName();
                if (e.key === 'Escape') {
                  setNameDraft(track.name);
                  setEditing(false);
                }
              }}
              className="bg-[#090d1b] border border-cyan-400 rounded px-1.5 py-0.5 text-xs font-bold text-white outline-none w-full min-w-0"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setNameDraft(track.name);
                setEditing(true);
              }}
              title="Double-click to rename track"
              className="text-xs font-bold text-slate-100 truncate"
            >
              {track.name}
            </span>
          )}
        </div>

        {canDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title="Delete Track"
            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Row 2: Mute / Solo / FX + Volume Slider */}
      <div className="flex items-center gap-1.5 pl-1.5">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onUpdate({ muted: !track.muted });
          }}
          title="Mute Track"
          className={`w-6 h-6 rounded-md text-[11px] font-black transition cursor-pointer shrink-0 ${
            track.muted
              ? 'bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.6)]'
              : 'bg-[#1a2240] text-slate-400 hover:text-white'
          }`}
        >
          M
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onUpdate({ solo: !track.solo });
          }}
          title="Solo Track (hear only this track)"
          className={`w-6 h-6 rounded-md text-[11px] font-black transition cursor-pointer shrink-0 ${
            track.solo
              ? 'bg-amber-400 text-slate-950 shadow-[0_0_10px_rgba(255,184,0,0.6)]'
              : 'bg-[#1a2240] text-slate-400 hover:text-white'
          }`}
        >
          S
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
            onOpenFx();
          }}
          title="Open Cool Sound Effects"
          className={`flex items-center gap-1 px-1.5 h-6 rounded-md text-[10px] font-extrabold transition cursor-pointer shrink-0 ${
            fxActive
              ? 'bg-fuchsia-500/25 border border-fuchsia-400 text-fuchsia-200 shadow-[0_0_10px_rgba(255,43,214,0.45)]'
              : 'bg-[#1a2240] border border-transparent text-slate-300 hover:text-cyan-200 hover:border-cyan-400/40'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>FX</span>
        </button>

        <input
          type="range"
          min={0}
          max={1.25}
          step={0.01}
          value={track.volume}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onUpdate({ volume: parseFloat(e.target.value) })}
          title={`Volume: ${Math.round(track.volume * 100)}%`}
          className="cyber-slider flex-1 min-w-[42px]"
        />
      </div>
    </div>
  );
};

import React from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import type { Clip, FilterPreset, Track, TrackEffects, VoiceFxPreset } from '../types/studio';
import { beatsToSeconds, DEFAULT_TRACK_EFFECTS, TRACK_COLORS } from '../types/studio';
import { clampClipFadePair, normalizeFades } from '../audio/clipEnvelope';

interface TrackFxDrawerProps {
  track: Track;
  bpm: number;
  selectedClip: { trackId: string; clip: Clip } | null;
  onUpdateEffects: (effects: TrackEffects) => void;
  onUpdatePan: (pan: number) => void;
  onUpdateClipFades: (
    trackId: string,
    clipId: string,
    fadeInBeats: number,
    fadeOutBeats: number,
    recordUndo?: boolean
  ) => void;
  onRecordUndoSnapshot: () => void;
  onCommitClipChange: () => void;
  onSelectClip: (sel: { trackId: string; clipId: string }) => void;
}

const VOICE_FX_MODES: Array<{
  id: VoiceFxPreset;
  label: string;
  emoji: string;
  desc: string;
}> = [
  { id: 'clean', label: 'Clean', emoji: '🎧', desc: 'Normal sound' },
  { id: 'chipmunk', label: 'Chipmunk', emoji: '🐿️', desc: 'High & fast!' },
  { id: 'monster', label: 'Monster', emoji: '🦖', desc: 'Deep & giant' },
  { id: 'robot', label: 'Robot', emoji: '🤖', desc: 'Cyber metallic' },
  { id: 'alien', label: 'Alien', emoji: '👽', desc: 'Space wobble' },
];

const FILTER_MODES: Array<{
  id: FilterPreset;
  label: string;
  emoji: string;
}> = [
  { id: 'none', label: 'Normal', emoji: '✨' },
  { id: 'underwater', label: 'Underwater', emoji: '🌊' },
  { id: 'radio', label: 'Retro Radio', emoji: '📻' },
  { id: 'bright', label: 'Super Bright', emoji: '⚡' },
  { id: 'telephone', label: 'Walkie-Talkie', emoji: '☎️' },
];

export const TrackFxDrawer: React.FC<TrackFxDrawerProps> = ({
  track,
  bpm,
  selectedClip,
  onUpdateEffects,
  onUpdatePan,
  onUpdateClipFades,
  onRecordUndoSnapshot,
  onCommitClipChange,
  onSelectClip,
}) => {
  const style = TRACK_COLORS[track.color];
  const fx = track.effects;

  const setFx = (patch: Partial<TrackEffects>) => {
    onUpdateEffects({ ...fx, ...patch });
  };

  // Prefer the currently selected clip; otherwise fall back to the first clip on the active track
  const fadeTarget =
    selectedClip ??
    (track.clips.length > 0 ? { trackId: track.id, clip: track.clips[0] } : null);

  const normalizedFades = fadeTarget
    ? normalizeFades(
        fadeTarget.clip.durationBeats,
        fadeTarget.clip.fadeInBeats,
        fadeTarget.clip.fadeOutBeats
      )
    : { fadeIn: 0, fadeOut: 0 };

  const hasClipFades = normalizedFades.fadeIn > 0 || normalizedFades.fadeOut > 0;

  return (
    <div className="h-full flex flex-col gap-3 p-3 bg-[#0c1021] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-fuchsia-400" />
          <span className="text-xs font-black uppercase tracking-wider text-slate-300">
            Sound Effects for
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${style.badge}`}
          >
            {track.name}
          </span>
        </div>

        <button
          onClick={() => {
            onUpdateEffects({ ...DEFAULT_TRACK_EFFECTS });
            onUpdatePan(0);
          }}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#141a33] hover:bg-[#1f284c] border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset FX</span>
        </button>
      </div>

      {/* Main Grid: Fun Voice FX + Sliders + Filter + Clip Fade In / Out */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 items-stretch">
        {/* Fun Voice / Sound Transformer */}
        <div className="lg:col-span-4 bg-[#12172d] rounded-2xl p-3 border border-slate-800">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-300 mb-2">
            Fun Voice &amp; Sound Transformer
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {VOICE_FX_MODES.map((m) => {
              const active = fx.voiceFx === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setFx({ voiceFx: m.id })}
                  className={`flex flex-col items-center justify-center p-1.5 rounded-xl border text-center transition cursor-pointer ${
                    active
                      ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white shadow-[0_0_14px_rgba(255,43,214,0.4)] scale-[1.03]'
                      : 'bg-[#0b1022] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="text-lg leading-none">{m.emoji}</span>
                  <span className="text-[10px] font-extrabold mt-1 leading-tight">{m.label}</span>
                  <span className="text-[9px] text-slate-400 leading-tight hidden xl:block">
                    {m.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sliders: Echo, Reverb, Bass Boost, Pan */}
        <div className="lg:col-span-3 bg-[#12172d] rounded-2xl p-3 border border-slate-800 flex flex-col gap-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
            Studio FX Knobs
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-200 w-24 shrink-0">🛸 Space Echo</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={fx.echo}
              onChange={(e) => setFx({ echo: parseFloat(e.target.value) })}
              className="cyber-slider flex-1 min-w-0"
            />
            <span className="font-mono-num text-[11px] font-bold text-cyan-300 w-8 text-right">
              {Math.round(fx.echo * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-200 w-24 shrink-0">🏛️ Reverb Hall</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={fx.reverb}
              onChange={(e) => setFx({ reverb: parseFloat(e.target.value) })}
              className="cyber-slider flex-1 min-w-0"
            />
            <span className="font-mono-num text-[11px] font-bold text-cyan-300 w-8 text-right">
              {Math.round(fx.reverb * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-200 w-24 shrink-0">💥 Bass Boost</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={fx.bassBoost}
              onChange={(e) => setFx({ bassBoost: parseFloat(e.target.value) })}
              className="cyber-slider flex-1 min-w-0"
            />
            <span className="font-mono-num text-[11px] font-bold text-cyan-300 w-8 text-right">
              {Math.round(fx.bassBoost * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-200 w-24 shrink-0">🎧 Left / Right</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={track.pan}
              onChange={(e) => onUpdatePan(parseFloat(e.target.value))}
              className="cyber-slider flex-1 min-w-0"
            />
            <span className="font-mono-num text-[11px] font-bold text-slate-300 w-8 text-right">
              {track.pan === 0 ? 'C' : track.pan < 0 ? `L${Math.round(Math.abs(track.pan) * 100)}` : `R${Math.round(track.pan * 100)}`}
            </span>
          </div>
        </div>

        {/* DJ Filter Mode */}
        <div className="lg:col-span-2 bg-[#12172d] rounded-2xl p-3 border border-slate-800">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-lime-300 mb-2">
            DJ Tone Filter
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_MODES.map((f) => {
              const active = fx.filter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setFx({ filter: f.id })}
                  className={`px-2 py-1 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    active
                      ? 'bg-lime-400/20 border-lime-400 text-lime-200 shadow-[0_0_12px_rgba(57,255,20,0.35)]'
                      : 'bg-[#0b1022] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {f.emoji} {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clip Fade In & Fade Out Card */}
        <div className="lg:col-span-3 bg-[#12172d] rounded-2xl p-3 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 truncate">
              Clip Fade In / Out
            </div>
            {fadeTarget && (
              <span
                className="text-[10px] font-bold text-slate-300 bg-[#0b1022] px-2 py-0.5 rounded-full border border-slate-700/80 max-w-[125px] truncate"
                title={fadeTarget.clip.name}
              >
                {fadeTarget.clip.name}
              </span>
            )}
          </div>

          {fadeTarget ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-cyan-200 w-20 shrink-0">↗ Fade In</span>
                <input
                  type="range"
                  min={0}
                  max={fadeTarget.clip.durationBeats}
                  step={0.25}
                  value={normalizedFades.fadeIn}
                  onMouseDown={onRecordUndoSnapshot}
                  onTouchStart={onRecordUndoSnapshot}
                  onChange={(e) => {
                    const nextIn = parseFloat(e.target.value);
                    const clamped = clampClipFadePair(
                      fadeTarget.clip.durationBeats,
                      nextIn,
                      normalizedFades.fadeOut,
                      'in'
                    );
                    onSelectClip({ trackId: fadeTarget.trackId, clipId: fadeTarget.clip.id });
                    onUpdateClipFades(
                      fadeTarget.trackId,
                      fadeTarget.clip.id,
                      clamped.fadeInBeats,
                      clamped.fadeOutBeats,
                      false
                    );
                  }}
                  onMouseUp={onCommitClipChange}
                  onTouchEnd={onCommitClipChange}
                  onKeyUp={onCommitClipChange}
                  className="cyber-slider flex-1 min-w-0"
                />
                <span className="font-mono-num text-[11px] font-bold text-cyan-300 w-12 text-right">
                  {normalizedFades.fadeIn > 0
                    ? `${Math.round(normalizedFades.fadeIn * 4) / 4}b`
                    : 'Off'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-fuchsia-200 w-20 shrink-0">↘ Fade Out</span>
                <input
                  type="range"
                  min={0}
                  max={fadeTarget.clip.durationBeats}
                  step={0.25}
                  value={normalizedFades.fadeOut}
                  onMouseDown={onRecordUndoSnapshot}
                  onTouchStart={onRecordUndoSnapshot}
                  onChange={(e) => {
                    const nextOut = parseFloat(e.target.value);
                    const clamped = clampClipFadePair(
                      fadeTarget.clip.durationBeats,
                      normalizedFades.fadeIn,
                      nextOut,
                      'out'
                    );
                    onSelectClip({ trackId: fadeTarget.trackId, clipId: fadeTarget.clip.id });
                    onUpdateClipFades(
                      fadeTarget.trackId,
                      fadeTarget.clip.id,
                      clamped.fadeInBeats,
                      clamped.fadeOutBeats,
                      false
                    );
                  }}
                  onMouseUp={onCommitClipChange}
                  onTouchEnd={onCommitClipChange}
                  onKeyUp={onCommitClipChange}
                  className="cyber-slider flex-1 min-w-0"
                />
                <span className="font-mono-num text-[11px] font-bold text-fuchsia-300 w-12 text-right">
                  {normalizedFades.fadeOut > 0
                    ? `${Math.round(normalizedFades.fadeOut * 4) / 4}b`
                    : 'Off'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <button
                  onClick={() => {
                    const smoothBeats = Math.min(
                      2,
                      Math.max(0.25, Math.round((fadeTarget.clip.durationBeats / 4) * 4) / 4)
                    );
                    const clamped = clampClipFadePair(
                      fadeTarget.clip.durationBeats,
                      smoothBeats,
                      smoothBeats,
                      'both'
                    );
                    onSelectClip({ trackId: fadeTarget.trackId, clipId: fadeTarget.clip.id });
                    onUpdateClipFades(
                      fadeTarget.trackId,
                      fadeTarget.clip.id,
                      clamped.fadeInBeats,
                      clamped.fadeOutBeats,
                      true
                    );
                  }}
                  className="flex-1 py-1 px-2 rounded-lg bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 hover:from-cyan-500/35 hover:to-fuchsia-500/35 border border-cyan-400/40 text-[11px] font-extrabold text-cyan-100 cursor-pointer transition"
                >
                  ✨ Smooth Both
                </button>
                <button
                  onClick={() =>
                    onUpdateClipFades(fadeTarget.trackId, fadeTarget.clip.id, 0, 0, true)
                  }
                  disabled={!hasClipFades}
                  className="px-2.5 py-1 rounded-lg bg-[#0b1022] hover:bg-[#1a2342] border border-slate-700 text-[11px] font-bold text-slate-300 disabled:opacity-35 cursor-pointer transition"
                >
                  Clear
                </button>
              </div>
              <div className="text-[10px] text-slate-400 leading-tight">
                {hasClipFades
                  ? `In: ${beatsToSeconds(normalizedFades.fadeIn, bpm).toFixed(1)}s • Out: ${beatsToSeconds(normalizedFades.fadeOut, bpm).toFixed(1)}s`
                  : 'Drag clip corner dots or sliders to fade'}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 py-3 text-center leading-relaxed">
              Add or click a sound clip on the timeline to apply Fade In &amp; Fade Out!
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

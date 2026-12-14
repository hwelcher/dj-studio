import React, { useEffect, useRef } from 'react';
import { Repeat } from 'lucide-react';
import type { AudioAsset, Clip, TrackColor } from '../types/studio';
import { secondsToBeats, TRACK_COLORS } from '../types/studio';
import {
  evaluateFadeEnvelope,
  fadeCurveValue,
  normalizeFades,
} from '../audio/clipEnvelope';

export type ClipDragMode = 'move' | 'resize-right' | 'fade-in' | 'fade-out';

interface ClipBlockProps {
  clip: Clip;
  asset?: AudioAsset;
  color: TrackColor;
  bpm: number;
  pixelsPerBeat: number;
  isSelected: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onDragStart: (e: React.MouseEvent, mode: ClipDragMode) => void;
  onDoubleClick: () => void;
}

function formatFadeBadge(beats: number): string {
  const rounded = Math.round(beats * 4) / 4;
  return Number.isInteger(rounded) ? `${rounded}b` : `${rounded.toFixed(1)}b`;
}

export const ClipBlock: React.FC<ClipBlockProps> = ({
  clip,
  asset,
  color,
  bpm,
  pixelsPerBeat,
  isSelected,
  onSelect,
  onDragStart,
  onDoubleClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const style = TRACK_COLORS[color];
  const leftPx = clip.startBeat * pixelsPerBeat;
  const widthPx = Math.max(24, clip.durationBeats * pixelsPerBeat);

  const { fadeIn, fadeOut } = normalizeFades(
    clip.durationBeats,
    clip.fadeInBeats,
    clip.fadeOutBeats
  );
  const fadeInRatio = clip.durationBeats > 0 ? fadeIn / clip.durationBeats : 0;
  const fadeOutRatio = clip.durationBeats > 0 ? fadeOut / clip.durationBeats : 0;
  const fadeInHandlePx = fadeInRatio * widthPx;
  const fadeOutHandlePx = fadeOutRatio * widthPx;

  const sourceBeats = Math.max(
    0.25,
    secondsToBeats(asset?.duration ?? clip.sourceDurationSeconds ?? 2, bpm)
  );
  const cycleWidthPx = sourceBeats * pixelsPerBeat;

  // Draw crisp neon waveform across the clip width with smooth fade tapering & curves
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const drawW = Math.min(2400, Math.max(24, Math.floor(widthPx)));
    const drawH = 54;
    canvas.width = drawW * dpr;
    canvas.height = drawH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, drawW, drawH);

    const fadeInPx = fadeInRatio * drawW;
    const fadeOutPx = fadeOutRatio * drawW;

    const peaks = asset?.peaks && asset.peaks.length > 0 ? asset.peaks : [0.25, 0.5, 0.35, 0.7, 0.4];
    const barGap = 2.5;
    const barW = 1.8;
    const midY = drawH / 2;

    ctx.fillStyle = style.waveFill;

    for (let x = 2; x < drawW - 2; x += barGap) {
      let normPos: number;
      if (clip.loopable && cycleWidthPx > 4) {
        normPos = (x % cycleWidthPx) / cycleWidthPx;
      } else {
        normPos = x / Math.max(1, cycleWidthPx);
      }

      if (normPos > 1) continue;
      const peakIdx = Math.min(peaks.length - 1, Math.floor(normPos * peaks.length));
      const amp = peaks[peakIdx] ?? 0.1;
      const env = evaluateFadeEnvelope(x, drawW, fadeInPx, fadeOutPx);
      const halfH = Math.max(1.2, amp * env * (drawH * 0.44));

      ctx.globalAlpha = 0.26 + 0.62 * env;
      ctx.fillRect(x, midY - halfH, barW, halfH * 2);
    }

    // Draw subtle loop boundary ticks when looped past 1 cycle
    if (clip.loopable && cycleWidthPx >= 16 && drawW > cycleWidthPx + 4) {
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      for (let lx = cycleWidthPx; lx < drawW - 4; lx += cycleWidthPx) {
        ctx.beginPath();
        ctx.moveTo(lx, 2);
        ctx.lineTo(lx, drawH - 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Draw Fade-In shaded veil + glowing S-curve
    if (fadeInPx > 1.5) {
      const steps = Math.max(12, Math.min(48, Math.ceil(fadeInPx / 3)));

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(fadeInPx, 0);
      for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const px = u * fadeInPx;
        const py = drawH * (1 - fadeCurveValue(u));
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(5, 8, 20, 0.58)';
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = u * fadeInPx;
        const py = Math.max(1.2, Math.min(drawH - 1, drawH * (1 - fadeCurveValue(u))));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.75;
      ctx.shadowColor = style.hex;
      ctx.shadowBlur = 7;
      ctx.stroke();
      ctx.restore();
    }

    // Draw Fade-Out shaded veil + glowing S-curve
    if (fadeOutPx > 1.5) {
      const startX = drawW - fadeOutPx;
      const steps = Math.max(12, Math.min(48, Math.ceil(fadeOutPx / 3)));

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(drawW, 0);
      ctx.lineTo(drawW, drawH);
      for (let i = steps; i >= 0; i--) {
        const u = i / steps; // 0 at startX, 1 at drawW
        const px = startX + u * fadeOutPx;
        const py = drawH * (1 - fadeCurveValue(1 - u));
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(5, 8, 20, 0.58)';
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = startX + u * fadeOutPx;
        const py = Math.max(1.2, Math.min(drawH - 1, drawH * (1 - fadeCurveValue(1 - u))));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.75;
      ctx.shadowColor = style.hex;
      ctx.shadowBlur = 7;
      ctx.stroke();
      ctx.restore();
    }
  }, [asset?.peaks, clip.loopable, cycleWidthPx, fadeInRatio, fadeOutRatio, style.hex, style.waveFill, widthPx]);

  const fadeInLeftPos = Math.max(2, Math.min(widthPx - 16, fadeIn > 0 ? fadeInHandlePx - 6 : 2));
  const fadeOutRightPos = Math.max(2, Math.min(widthPx - 16, fadeOut > 0 ? fadeOutHandlePx - 6 : 2));

  return (
    <div
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        onSelect(e);
        onDragStart(e, 'move');
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick();
      }}
      className={`absolute top-1.5 bottom-1.5 rounded-xl border overflow-hidden select-none cursor-grab active:cursor-grabbing transition-shadow group ${
        style.bgSoft
      } ${
        isSelected
          ? `${style.border} ring-2 ring-white/80 ${style.glow} z-20`
          : `${style.border} opacity-95 hover:opacity-100 hover:brightness-110 z-10`
      }`}
    >
      {/* Top Neon Header Strip */}
      <div
        className="h-5 px-2 flex items-center justify-between gap-1 text-[11px] font-bold text-white/95 truncate"
        style={{ backgroundColor: `${style.hex}33` }}
      >
        <span className="truncate drop-shadow-sm">{clip.name}</span>
        <div className="flex items-center gap-1 shrink-0">
          {(fadeIn > 0 || fadeOut > 0) && widthPx >= 68 && (
            <span
              className="px-1 py-0 rounded bg-black/35 text-[9px] font-mono-num font-bold text-white/90 leading-tight"
              title={`Fade In: ${formatFadeBadge(fadeIn)} • Fade Out: ${formatFadeBadge(fadeOut)}`}
            >
              {fadeIn > 0 ? `↗${formatFadeBadge(fadeIn)}` : ''}
              {fadeIn > 0 && fadeOut > 0 ? ' ' : ''}
              {fadeOut > 0 ? `↘${formatFadeBadge(fadeOut)}` : ''}
            </span>
          )}
          {clip.loopable && (
            <Repeat className="w-3 h-3 shrink-0 text-white/80" />
          )}
        </div>
      </div>

      {/* Waveform Canvas */}
      <div className="relative h-[calc(100%-20px)] w-full pointer-events-none">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
        />
      </div>

      {/* Draggable Fade-In Handle (top-left of waveform) */}
      <div
        style={{ left: `${fadeInLeftPos}px` }}
        onMouseDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          onDragStart(e, 'fade-in');
        }}
        title={
          fadeIn > 0
            ? `Fade In: ${formatFadeBadge(fadeIn)} (drag left/right to adjust)`
            : 'Drag right to add Fade In'
        }
        className={`absolute top-[22px] w-3.5 h-3.5 rounded-full cursor-ew-resize z-30 flex items-center justify-center transition-opacity ${
          fadeIn > 0
            ? 'opacity-100'
            : isSelected
              ? 'opacity-85 hover:opacity-100'
              : 'opacity-0 group-hover:opacity-95'
        }`}
      >
        <div
          className={`w-2.5 h-2.5 rounded-full border-2 border-[#080b16] transition-transform hover:scale-125 ${
            fadeIn > 0 ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)]' : 'bg-white/80'
          }`}
          style={fadeIn > 0 ? { boxShadow: `0 0 8px ${style.hex}` } : undefined}
        />
      </div>

      {/* Draggable Fade-Out Handle (top-right of waveform) */}
      <div
        style={{ right: `${fadeOutRightPos}px` }}
        onMouseDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          onDragStart(e, 'fade-out');
        }}
        title={
          fadeOut > 0
            ? `Fade Out: ${formatFadeBadge(fadeOut)} (drag left/right to adjust)`
            : 'Drag left to add Fade Out'
        }
        className={`absolute top-[22px] w-3.5 h-3.5 rounded-full cursor-ew-resize z-30 flex items-center justify-center transition-opacity ${
          fadeOut > 0
            ? 'opacity-100'
            : isSelected
              ? 'opacity-85 hover:opacity-100'
              : 'opacity-0 group-hover:opacity-95'
        }`}
      >
        <div
          className={`w-2.5 h-2.5 rounded-full border-2 border-[#080b16] transition-transform hover:scale-125 ${
            fadeOut > 0 ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)]' : 'bg-white/80'
          }`}
          style={fadeOut > 0 ? { boxShadow: `0 0 8px ${style.hex}` } : undefined}
        />
      </div>

      {/* Right Resize / Loop-Stretch Handle */}
      <div
        onMouseDown={(e) => {
          e.stopPropagation();
          onSelect(e);
          onDragStart(e, 'resize-right');
        }}
        title={clip.loopable ? 'Drag to loop longer or trim shorter' : 'Drag to trim length'}
        className="absolute top-[36px] right-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center bg-gradient-to-l from-white/25 to-transparent opacity-0 group-hover:opacity-100 hover:opacity-100 transition z-20"
      >
        <div className="w-1 h-6 rounded-full bg-white/85" />
      </div>
    </div>
  );
};

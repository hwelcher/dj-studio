import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';

interface VisualizerProps {
  isPlaying: boolean;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const barCount = 20;
    const smoothLevels = new Float32Array(barCount);

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = audioEngine.getAnalyser();
      let freqData: Uint8Array<ArrayBuffer> | null = null;
      if (analyser) {
        freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        analyser.getByteFrequencyData(freqData);
      }

      const gap = 2;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        let target = 0.08;
        if (freqData && freqData.length > 0) {
          const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.72)));
          target = Math.max(0.08, freqData[binIdx] / 255);
        } else if (isPlaying) {
          target = 0.2;
        }
        smoothLevels[i] = smoothLevels[i] * 0.65 + target * 0.35;
        const barH = Math.max(3, smoothLevels[i] * (height - 4));
        const x = i * (barWidth + gap);
        const y = height - barH;

        // Neon cyan -> magenta -> lime gradient across spectrum
        const ratio = i / (barCount - 1);
        const grad = ctx.createLinearGradient(0, height, 0, 0);
        if (ratio < 0.5) {
          grad.addColorStop(0, '#00f5ff');
          grad.addColorStop(1, '#a855f7');
        } else {
          grad.addColorStop(0, '#ff2bd6');
          grad.addColorStop(1, '#39ff14');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div
      className="hidden xl:flex items-center px-2.5 py-1.5 rounded-xl bg-[#0d1224] border border-cyan-500/25 shadow-inner"
      title="Live Audio Spectrum"
    >
      <canvas ref={canvasRef} width={118} height={28} className="block" />
    </div>
  );
};

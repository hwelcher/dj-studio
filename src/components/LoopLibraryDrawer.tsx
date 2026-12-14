import React, { useRef, useState } from 'react';
import { Play, Square, Plus } from 'lucide-react';
import {
  LOOP_CATEGORIES,
  LOOP_LIBRARY,
  renderLoopToBuffer,
  type LoopCategory,
  type LoopDefinition,
} from '../audio/loopLibrary';
import { audioEngine } from '../audio/audioEngine';
import { TRACK_COLORS } from '../types/studio';

interface LoopLibraryDrawerProps {
  bpm: number;
  onAddLoopToTrack: (loop: LoopDefinition, preRendered?: AudioBuffer) => Promise<void>;
}

export const LoopLibraryDrawer: React.FC<LoopLibraryDrawerProps> = ({
  bpm,
  onAddLoopToTrack,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | LoopCategory>('All');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());

  const getOrRender = async (loop: LoopDefinition): Promise<AudioBuffer> => {
    const key = `${loop.id}@${bpm}`;
    const cached = bufferCacheRef.current.get(key);
    if (cached) return cached;
    const buf = await renderLoopToBuffer(loop, bpm);
    bufferCacheRef.current.set(key, buf);
    return buf;
  };

  const handlePreview = async (loop: LoopDefinition) => {
    if (previewingId === loop.id) {
      audioEngine.stopPreview();
      setPreviewingId(null);
      return;
    }

    setBusyId(loop.id);
    try {
      const buf = await getOrRender(loop);
      setPreviewingId(loop.id);
      audioEngine.previewBuffer(buf, () => {
        setPreviewingId((curr) => (curr === loop.id ? null : curr));
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (loop: LoopDefinition) => {
    setBusyId(loop.id);
    try {
      const buf = await getOrRender(loop);
      await onAddLoopToTrack(loop, buf);
    } finally {
      setBusyId(null);
    }
  };

  const filteredLoops =
    selectedCategory === 'All'
      ? LOOP_LIBRARY
      : LOOP_LIBRARY.filter((l) => l.category === selectedCategory);

  return (
    <div className="h-full flex flex-col gap-2.5 p-3 bg-[#0c1021]">
      {/* Category Pills */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['All', ...LOOP_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-[0_0_12px_rgba(0,245,255,0.45)]'
                  : 'bg-[#141a33] border-slate-700/80 text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
          All loops auto-match your song speed ({bpm} BPM)!
        </span>
      </div>

      {/* Cards Grid */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 pr-1">
        {filteredLoops.map((loop) => {
          const style = TRACK_COLORS[loop.color];
          const isPlaying = previewingId === loop.id;
          const isBusy = busyId === loop.id;

          return (
            <div
              key={loop.id}
              className={`rounded-xl p-2.5 bg-[#12172d] border transition flex items-center justify-between gap-2 ${
                isPlaying
                  ? `${style.border} ${style.glow}`
                  : 'border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  onClick={() => handlePreview(loop)}
                  disabled={isBusy}
                  title={isPlaying ? 'Stop preview' : 'Listen to loop'}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition cursor-pointer ${
                    isPlaying
                      ? 'bg-lime-400 text-slate-950 border-lime-300 shadow-[0_0_12px_rgba(57,255,20,0.6)]'
                      : 'bg-[#1a2242] hover:bg-[#232d57] text-cyan-300 border-slate-700'
                  }`}
                >
                  {isPlaying ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">{loop.emoji}</span>
                    <span className="text-xs font-extrabold text-white truncate">
                      {loop.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                    {loop.description}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${style.badge}`}>
                      {loop.category}
                    </span>
                    <span className="text-[9px] font-mono-num text-slate-400">
                      {loop.bars} {loop.bars === 1 ? 'bar' : 'bars'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleAdd(loop)}
                disabled={isBusy}
                title="Add this loop to the selected track"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-400/15 hover:bg-cyan-400 text-cyan-200 hover:text-slate-950 border border-cyan-400/50 text-xs font-black transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

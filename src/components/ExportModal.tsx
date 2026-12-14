import React, { useState } from 'react';
import { X, Download, CheckCircle2, Music, AlertCircle } from 'lucide-react';
import type { AudioAsset, Project } from '../types/studio';
import { beatsToSeconds } from '../types/studio';
import {
  exportProjectToAudioFile,
  getProjectContentEndBeat,
  triggerBlobDownload,
  type ExportProgress,
} from '../audio/mp3Exporter';

interface ExportModalProps {
  project: Project;
  assets: Map<string, AudioAsset>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  assets,
  onClose,
}) => {
  const [format, setFormat] = useState<'mp3' | 'wav'>('mp3');
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportedFile, setExportedFile] = useState<string | null>(null);

  const endBeat = getProjectContentEndBeat(project);
  const durationSec = beatsToSeconds(endBeat, project.bpm);
  const mins = Math.floor(durationSec / 60);
  const secs = Math.round(durationSec % 60);
  const clipCount = project.tracks.reduce((sum, t) => sum + t.clips.length, 0);

  const handleExport = async () => {
    setErrorMsg(null);
    setExportedFile(null);
    setProgress({ stage: 'rendering', percent: 5, message: 'Starting mixdown...' });

    try {
      const { blob, filename } = await exportProjectToAudioFile(
        project,
        assets,
        format,
        (p) => setProgress(p)
      );
      triggerBlobDownload(blob, filename);
      setExportedFile(filename);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
      setProgress(null);
    }
  };

  const isWorking = progress !== null && progress.stage !== 'done';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#0e1326] border border-fuchsia-500/40 shadow-[0_0_45px_rgba(255,43,214,0.22)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0a0e1d] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-fuchsia-400" />
            <h2 className="text-lg font-black text-white">Export Your Song</h2>
          </div>
          <button
            onClick={onClose}
            disabled={isWorking}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Song Summary */}
          <div className="p-3.5 rounded-2xl bg-[#131932] border border-slate-800 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center text-slate-950 shrink-0">
              <Music className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black text-white truncate">{project.name}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                {clipCount === 0
                  ? 'No clips on timeline yet'
                  : `${mins}:${secs.toString().padStart(2, '0')} length • ${project.bpm} BPM • ${clipCount} clips`}
              </div>
            </div>
          </div>

          {/* Format Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => setFormat('mp3')}
              disabled={isWorking}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                format === 'mp3'
                  ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white shadow-[0_0_16px_rgba(255,43,214,0.3)]'
                  : 'bg-[#12172d] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-black">MP3 Audio</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Best for sharing & phones (Recommended)
              </div>
            </button>

            <button
              onClick={() => setFormat('wav')}
              disabled={isWorking}
              className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                format === 'wav'
                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_16px_rgba(0,245,255,0.3)]'
                  : 'bg-[#12172d] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-black">WAV Studio</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Uncompressed high quality
              </div>
            </button>
          </div>

          {/* Progress Bar */}
          {progress && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-cyan-300">{progress.message}</span>
                <span className="font-mono-num text-white">{progress.percent}%</span>
              </div>
              <div className="h-3 rounded-full bg-[#090d1b] border border-slate-800 overflow-hidden">
                <div
                  style={{ width: `${progress.percent}%` }}
                  className="h-full bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-lime-400 transition-all duration-150"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {exportedFile && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-lime-400/15 border border-lime-400/50 text-lime-200 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-lime-400" />
              <span>Saved "{exportedFile}" to your Downloads folder!</span>
            </div>
          )}

          <button
            onClick={handleExport}
            disabled={isWorking || clipCount === 0}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-400 hover:brightness-110 disabled:opacity-40 disabled:pointer-events-none text-white font-black text-sm shadow-[0_0_24px_rgba(255,43,214,0.4)] transition cursor-pointer flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>
              {isWorking
                ? 'Mixing Your Hit Track...'
                : `Download ${format.toUpperCase()} Song`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

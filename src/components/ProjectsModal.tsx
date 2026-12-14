import React, { useRef, useState } from 'react';
import {
  X,
  FolderOpen,
  Plus,
  Trash2,
  Download,
  Upload,
  Music,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { ProjectSummary } from '../types/studio';
import { STARTER_TEMPLATES, type StarterTemplateId } from '../storage/templates';

interface ProjectsModalProps {
  currentProjectId: string;
  currentProjectName: string;
  savedProjects: ProjectSummary[];
  onClose: () => void;
  onCreateFromTemplate: (templateId: StarterTemplateId, name: string) => Promise<void>;
  onOpenProject: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onExportProjectFile: () => Promise<void>;
  onImportProjectFile: (file: File) => Promise<void>;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  currentProjectId,
  currentProjectName,
  savedProjects,
  onClose,
  onCreateFromTemplate,
  onOpenProject,
  onDeleteProject,
  onExportProjectFile,
  onImportProjectFile,
}) => {
  const [tab, setTab] = useState<'saved' | 'new'>('saved');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTemplate = async (templateId: StarterTemplateId) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onCreateFromTemplate(templateId, newName);
      onClose();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to create project');
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = async (id: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onOpenProject(id);
      onClose();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to open project');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onImportProjectFile(file);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load project file');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-[#0e1326] border border-cyan-500/35 shadow-[0_0_45px_rgba(0,245,255,0.2)] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0a0e1d] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-cyan-300" />
            <h2 className="text-lg font-black text-white">My Studio Projects</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('saved')}
              className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                tab === 'saved'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_0_14px_rgba(0,245,255,0.45)]'
                  : 'bg-[#161e3b] text-slate-300 hover:text-white'
              }`}
            >
              Saved Songs ({savedProjects.length})
            </button>
            <button
              onClick={() => setTab('new')}
              className={`flex items-center gap-1 px-4 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                tab === 'new'
                  ? 'bg-fuchsia-500 text-white shadow-[0_0_14px_rgba(255,43,214,0.45)]'
                  : 'bg-[#161e3b] text-slate-300 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Song</span>
            </button>
          </div>

          {/* Portable .djproj Backup / Restore */}
          <div className="flex items-center gap-2">
            <button
              onClick={onExportProjectFile}
              disabled={busy}
              title={`Download "${currentProjectName}.djproj" backup file`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151c38] hover:bg-[#1e284d] border border-slate-700 text-xs font-bold text-cyan-200 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save .djproj File</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              title="Open a .djproj project file from your computer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151c38] hover:bg-[#1e284d] border border-slate-700 text-xs font-bold text-purple-200 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Open .djproj</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {tab === 'saved' ? (
            savedProjects.length === 0 ? (
              <div className="text-center py-10">
                <Music className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                <div className="text-sm font-bold text-slate-300">No saved songs yet!</div>
                <p className="text-xs text-slate-500 mt-1">
                  Hit Save in the top bar or start a new song template.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {savedProjects.map((p) => {
                  const isCurrent = p.id === currentProjectId;
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                        isCurrent
                          ? 'bg-cyan-500/12 border-cyan-400/60'
                          : 'bg-[#131932] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-white truncate">
                            {p.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-400/20 text-cyan-300 border border-cyan-400/40">
                              OPEN NOW
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                          <span className="font-mono-num text-fuchsia-300 font-bold">
                            {p.bpm} BPM
                          </span>
                          <span>{p.trackCount} tracks</span>
                          <span>{p.clipCount} clips</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDate(p.updatedAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isCurrent && (
                          <button
                            onClick={() => handleOpen(p.id)}
                            disabled={busy}
                            className="px-3.5 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs transition cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteProject(p.id)}
                          disabled={busy}
                          title="Delete saved song"
                          className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/25 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Song Name (optional)
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Galactic Beat Drop, Super Remix..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0e1d] border border-slate-700 focus:border-cyan-400 text-sm font-bold text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => handleTemplate(tpl.id)}
                    disabled={busy}
                    className={`p-4 rounded-2xl bg-gradient-to-br ${tpl.accent} border text-left hover:scale-[1.02] transition flex flex-col justify-between gap-3 cursor-pointer`}
                  >
                    <div>
                      <div className="text-2xl mb-1.5">{tpl.emoji}</div>
                      <div className="text-sm font-black text-white">{tpl.name}</div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {tpl.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-cyan-200">
                      <span>{tpl.bpm} BPM</span>
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> Start
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Drum,
  Music,
  Library,
  Keyboard,
  Mic,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AudioAsset,
  Clip,
  DrumPattern,
  MelodyPattern,
  Project,
  ProjectSummary,
  Track,
  TrackEffects,
} from './types/studio';
import {
  beatsToSeconds,
  createId,
  DEFAULT_TRACK_EFFECTS,
  secondsToBeats,
  TRACK_COLOR_ORDER,
} from './types/studio';
import { audioEngine } from './audio/audioEngine';
import { audioBufferToWavBlob, extractWaveformPeaks } from './audio/wavUtils';
import { renderDrumPatternToBuffer } from './audio/drumSynth';
import { renderMelodyPatternToBuffer } from './audio/melodySynth';
import { renderLoopToBuffer, type LoopDefinition } from './audio/loopLibrary';
import { clampClipFadePair } from './audio/clipEnvelope';
import { triggerBlobDownload } from './audio/mp3Exporter';
import {
  deleteProjectFromLibrary,
  listSavedProjects,
  loadProjectFromLibrary,
  parseProjectFile,
  saveProjectToLibrary,
  serializeProjectToFile,
} from './storage/projectStorage';
import { buildStarterProject, type StarterTemplateId } from './storage/templates';

import { TopBar } from './components/TopBar';
import { Timeline } from './components/Timeline';
import { BeatMakerDrawer } from './components/BeatMakerDrawer';
import { MelodyMakerDrawer } from './components/MelodyMakerDrawer';
import { LoopLibraryDrawer } from './components/LoopLibraryDrawer';
import { SynthKeyboardDrawer } from './components/SynthKeyboardDrawer';
import { MicRecorderDrawer } from './components/MicRecorderDrawer';
import { TrackFxDrawer } from './components/TrackFxDrawer';
import { ProjectsModal } from './components/ProjectsModal';
import { ExportModal } from './components/ExportModal';

type DockTab = 'beats' | 'melody' | 'loops' | 'synth' | 'mic' | 'fx';

export function App() {
  const [project, setProject] = useState<Project | null>(null);
  const [assets, setAssets] = useState<Map<string, AudioAsset>>(() => new Map());
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [loadingMsg, setLoadingMsg] = useState<string>('Warming up the NeonBeat Studio...');

  // Playback & transport state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);

  // Selection & view state
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [selectedClip, setSelectedClip] = useState<{ trackId: string; clipId: string } | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pixelsPerBeat, setPixelsPerBeat] = useState(34);

  // Bottom Creative Dock
  const [activeTab, setActiveTab] = useState<DockTab>('loops');
  const [dockOpen, setDockOpen] = useState(true);
  const [editingDrumClip, setEditingDrumClip] = useState<{
    trackId: string;
    clipId: string;
    pattern: DrumPattern;
  } | null>(null);
  const [editingMelodyClip, setEditingMelodyClip] = useState<{
    trackId: string;
    clipId: string;
    pattern: MelodyPattern;
  } | null>(null);

  // Modals & status
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<Project[]>([]);
  const [redoStack, setRedoStack] = useState<Project[]>([]);

  // Refs for fresh state inside animation loops / timers
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;
  const assetsRef = useRef<Map<string, AudioAsset>>(assets);
  assetsRef.current = assets;
  const currentBeatRef = useRef(currentBeat);
  currentBeatRef.current = currentBeat;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  /**
   * Decodes any audio assets that do not yet have an in-memory AudioBuffer.
   */
  const decodeMissingAssets = useCallback(async (assetList: AudioAsset[]) => {
    const map = new Map<string, AudioAsset>();
    for (const a of assetList) {
      if (a.buffer) {
        map.set(a.id, a);
      } else {
        try {
          const buf = await audioEngine.decodeAudioBlob(a.blob);
          const peaks = a.peaks.length > 0 ? a.peaks : extractWaveformPeaks(buf, 160);
          map.set(a.id, { ...a, buffer: buf, duration: buf.duration, peaks });
        } catch (err) {
          console.warn('Could not decode audio asset:', a.name, err);
          map.set(a.id, a);
        }
      }
    }
    return map;
  }, []);

  const refreshProjectList = useCallback(async () => {
    try {
      const list = await listSavedProjects();
      setSavedProjects(list);
    } catch (e) {
      console.warn('IndexedDB unavailable:', e);
    }
  }, []);

  // Initial App Boot: load last saved project OR create Neon Party Jam starter!
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listSavedProjects();
        if (cancelled) return;
        setSavedProjects(list);

        if (list.length > 0) {
          setLoadingMsg(`Loading "${list[0].name}"...`);
          const loaded = await loadProjectFromLibrary(list[0].id);
          if (loaded && !cancelled) {
            const decodedMap = await decodeMissingAssets(loaded.assets);
            if (!cancelled) {
              setProject(loaded.project);
              setAssets(decodedMap);
              setSelectedTrackId(loaded.project.tracks[0]?.id ?? '');
              setSaveStatus('saved');
              setLoadingMsg('');
              return;
            }
          }
        }

        // First-time visit: build Neon Party Jam starter template!
        setLoadingMsg('Crafting your starter Neon Party Jam...');
        const starter = await buildStarterProject('neon-jam');
        if (cancelled) return;
        const map = new Map<string, AudioAsset>();
        starter.assets.forEach((a) => map.set(a.id, a));
        setProject(starter.project);
        setAssets(map);
        setSelectedTrackId(starter.project.tracks[0]?.id ?? '');
        try {
          await saveProjectToLibrary(starter.project, map);
          await refreshProjectList();
        } catch {
          // ignore if storage blocked
        }
        setSaveStatus('saved');
        setLoadingMsg('');
      } catch (err) {
        console.error('Boot error:', err);
        const blank = await buildStarterProject('blank');
        if (!cancelled) {
          setProject(blank.project);
          setAssets(new Map());
          setSelectedTrackId(blank.project.tracks[0]?.id ?? '');
          setLoadingMsg('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [decodeMissingAssets, refreshProjectList]);

  // Project mutation helper with Undo/Redo support
  const mutateProject = useCallback(
    (updater: (prev: Project) => Project, recordUndo = true) => {
      setProject((prev) => {
        if (!prev) return prev;
        if (recordUndo) {
          setUndoStack((s) => [...s.slice(-29), prev]);
          setRedoStack([]);
        }
        const next = updater(prev);
        // Auto-expand timeline if any clip gets close to the end
        let furthestBeat = 0;
        for (const t of next.tracks) {
          for (const c of t.clips) {
            furthestBeat = Math.max(furthestBeat, c.startBeat + c.durationBeats);
          }
        }
        const neededBeats = Math.max(64, Math.ceil((furthestBeat + 16) / 16) * 16);
        const finalNext =
          neededBeats > next.totalBeats ? { ...next, totalBeats: neededBeats } : next;

        setSaveStatus('unsaved');
        return finalNext;
      });
    },
    []
  );

  // Save handler (manual + auto-save)
  const handleSaveProject = useCallback(
    async (silent = false) => {
      const p = projectRef.current;
      if (!p) return;
      setSaveStatus('saving');
      try {
        await saveProjectToLibrary(p, assetsRef.current);
        await refreshProjectList();
        setSaveStatus('saved');
        if (!silent) showToast(`Saved "${p.name}"!`);
      } catch (e) {
        console.error('Save failed:', e);
        setSaveStatus('unsaved');
        if (!silent) showToast('Could not save to browser storage.');
      }
    },
    [refreshProjectList, showToast]
  );

  // Silent auto-save 4 seconds after unsaved edits
  useEffect(() => {
    if (saveStatus !== 'unsaved' || !project) return;
    const timer = window.setTimeout(() => {
      void handleSaveProject(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [saveStatus, project, handleSaveProject]);

  // ==================== PLAYBACK ENGINE LOOP ====================

  const startPlaybackFrom = useCallback((beat: number) => {
    const p = projectRef.current;
    if (!p) return;
    audioEngine.stopPreview();
    audioEngine.startPlayback(p, assetsRef.current, beat);
    setCurrentBeat(beat);
    setIsPlaying(true);
  }, []);

  const stopPlayback = useCallback((resetBeat?: number) => {
    audioEngine.stopPlayback();
    setIsPlaying(false);
    if (resetBeat !== undefined) {
      setCurrentBeat(resetBeat);
    }
  }, []);

  const togglePlayback = useCallback(() => {
    if (isPlayingRef.current) {
      const curr = audioEngine.getCurrentBeat();
      stopPlayback(curr ?? currentBeatRef.current);
    } else {
      const p = projectRef.current;
      if (!p) return;
      let startAt = currentBeatRef.current;
      if (p.loopEnabled && (startAt >= p.loopEndBeat || startAt < p.loopStartBeat)) {
        startAt = p.loopStartBeat;
      } else if (startAt >= p.totalBeats - 0.1) {
        startAt = 0;
      }
      startPlaybackFrom(startAt);
    }
  }, [startPlaybackFrom, stopPlayback]);

  // 60fps playhead animation + loop wrap
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const beat = audioEngine.getCurrentBeat();
      const p = projectRef.current;
      if (beat === null || !p) {
        setIsPlaying(false);
        return;
      }

      if (p.loopEnabled && p.loopEndBeat > p.loopStartBeat && beat >= p.loopEndBeat) {
        audioEngine.startPlayback(p, assetsRef.current, p.loopStartBeat);
        setCurrentBeat(p.loopStartBeat);
      } else if (!p.loopEnabled && beat >= p.totalBeats) {
        audioEngine.stopPlayback();
        setIsPlaying(false);
        setCurrentBeat(0);
        return;
      } else {
        setCurrentBeat(beat);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Live mixer update (volume / mute / solo / pan) without interrupting playback
  useEffect(() => {
    if (!project) return;
    audioEngine.setMasterVolume(project.masterVolume);
    if (isPlaying) {
      audioEngine.updateLiveMixer(project.tracks);
    }
  }, [project, isPlaying]);

  // Restart playback cleanly if FX / clips / BPM changed while playing
  const restartIfPlaying = useCallback(() => {
    if (isPlayingRef.current) {
      const curr = audioEngine.getCurrentBeat() ?? currentBeatRef.current;
      // Delay 1 tick so React state ref updates
      window.setTimeout(() => {
        if (isPlayingRef.current && projectRef.current) {
          audioEngine.startPlayback(projectRef.current, assetsRef.current, curr);
        }
      }, 20);
    }
  }, []);

  // ==================== UNDO / REDO & SHORTCUTS ====================

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (projectRef.current) {
        setRedoStack((r) => [...r, projectRef.current!]);
      }
      setProject(last);
      setSaveStatus('unsaved');
      restartIfPlaying();
      return prev.slice(0, -1);
    });
  }, [restartIfPlaying]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      if (projectRef.current) {
        setUndoStack((u) => [...u, projectRef.current!]);
      }
      setProject(next);
      setSaveStatus('unsaved');
      restartIfPlaying();
      return prev.slice(0, -1);
    });
  }, [restartIfPlaying]);

  const handleDeleteClip = useCallback(
    (trackId: string, clipId: string) => {
      mutateProject((p) => ({
        ...p,
        tracks: p.tracks.map((t) =>
          t.id === trackId ? { ...t, clips: t.clips.filter((c) => c.id !== clipId) } : t
        ),
      }));
      setSelectedClip(null);
      restartIfPlaying();
    },
    [mutateProject, restartIfPlaying]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveProject(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayback();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClip) {
        e.preventDefault();
        handleDeleteClip(selectedClip.trackId, selectedClip.clipId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteClip, handleRedo, handleSaveProject, handleUndo, selectedClip, togglePlayback]);

  // ==================== ASSET & CLIP CREATION HELPERS ====================

  const addBufferClipToTrack = useCallback(
    (
      buffer: AudioBuffer,
      options: {
        name: string;
        trackId?: string;
        startBeat?: number;
        durationBeats?: number;
        loopable?: boolean;
        sourceType: Clip['sourceType'];
        drumPattern?: DrumPattern;
        melodyPattern?: MelodyPattern;
        loopPresetId?: string;
        originalBlob?: Blob;
        mimeType?: string;
      }
    ) => {
      const p = projectRef.current;
      if (!p) return;

      const blob = options.originalBlob ?? audioBufferToWavBlob(buffer);
      const peaks = extractWaveformPeaks(buffer, 160);
      const assetId = createId('ast');
      const asset: AudioAsset = {
        id: assetId,
        name: options.name,
        mimeType: options.mimeType ?? 'audio/wav',
        blob,
        duration: buffer.duration,
        peaks,
        buffer,
      };

      setAssets((prev) => {
        const next = new Map(prev);
        next.set(assetId, asset);
        return next;
      });

      const targetTrackId =
        options.trackId && p.tracks.some((t) => t.id === options.trackId)
          ? options.trackId
          : selectedTrackId || p.tracks[0]?.id;

      const naturalBeats = Math.max(0.5, secondsToBeats(buffer.duration, p.bpm));
      const clipDuration = Math.max(0.5, options.durationBeats ?? Math.round(naturalBeats * 4) / 4);
      let startBeat = Math.max(0, options.startBeat ?? Math.round(currentBeatRef.current * 2) / 2);

      // Avoid stacking directly on top of an existing clip on the same track (for beats/loops/imports)
      if (options.sourceType !== 'mic' && options.sourceType !== 'synth') {
        const targetTrackObj = p.tracks.find((t) => t.id === targetTrackId);
        if (targetTrackObj && targetTrackObj.clips.length > 0) {
          let guard = 0;
          while (guard < 32) {
            const colliding = targetTrackObj.clips.find(
              (c) => startBeat < c.startBeat + c.durationBeats - 0.05 && startBeat + clipDuration > c.startBeat + 0.05
            );
            if (!colliding) break;
            startBeat = colliding.startBeat + colliding.durationBeats;
            guard += 1;
          }
        }
      }

      const newClip: Clip = {
        id: createId('clip'),
        name: options.name,
        audioAssetId: assetId,
        startBeat: Math.max(0, startBeat),
        durationBeats: clipDuration,
        offsetSeconds: 0,
        sourceDurationSeconds: buffer.duration,
        loopable: options.loopable ?? false,
        gain: 1,
        fadeInBeats: 0,
        fadeOutBeats: 0,
        sourceType: options.sourceType,
        drumPattern: options.drumPattern,
        melodyPattern: options.melodyPattern,
        loopPresetId: options.loopPresetId,
      };

      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === targetTrackId ? { ...t, clips: [...t.clips, newClip] } : t
        ),
      }));

      setSelectedTrackId(targetTrackId);
      setSelectedClip({ trackId: targetTrackId, clipId: newClip.id });
      restartIfPlaying();
    },
    [mutateProject, restartIfPlaying, selectedTrackId]
  );

  // Import MP3 / WAV audio files (via file picker or drag & drop)
  const handleImportAudioFiles = useCallback(
    async (files: FileList | File[], trackId?: string, dropBeat?: number) => {
      const p = projectRef.current;
      if (!p) return;

      let beatCursor = dropBeat ?? currentBeatRef.current;
      for (const file of Array.from(files)) {
        try {
          const buffer = await audioEngine.decodeAudioBlob(file);
          const cleanName = file.name.replace(/\.[^.]+$/, '');
          addBufferClipToTrack(buffer, {
            name: cleanName,
            trackId: trackId ?? selectedTrackId,
            startBeat: beatCursor,
            loopable: false,
            sourceType: 'import',
            originalBlob: file,
            mimeType: file.type || 'audio/mpeg',
          });
          beatCursor += Math.ceil(secondsToBeats(buffer.duration, p.bpm));
          showToast(`Imported "${cleanName}"!`);
        } catch (err) {
          console.error('Import audio error:', err);
          showToast(`Could not import "${file.name}". Please use MP3 or WAV files.`);
        }
      }
    },
    [addBufferClipToTrack, selectedTrackId, showToast]
  );

  // Beat Maker drop / update
  const handleDropBeat = async (
    pattern: DrumPattern,
    barsToLoop: number,
    editingTarget?: { trackId: string; clipId: string }
  ) => {
    const p = projectRef.current;
    if (!p) return;

    const buffer = await renderDrumPatternToBuffer(pattern, p.bpm);

    if (editingTarget) {
      const blob = audioBufferToWavBlob(buffer);
      const peaks = extractWaveformPeaks(buffer, 160);
      const assetId = createId('ast');
      const asset: AudioAsset = {
        id: assetId,
        name: pattern.name,
        mimeType: 'audio/wav',
        blob,
        duration: buffer.duration,
        peaks,
        buffer,
      };
      setAssets((prev) => {
        const next = new Map(prev);
        next.set(assetId, asset);
        return next;
      });
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === editingTarget.trackId
            ? {
                ...t,
                clips: t.clips.map((c) =>
                  c.id === editingTarget.clipId
                    ? {
                        ...c,
                        name: pattern.name,
                        audioAssetId: assetId,
                        sourceDurationSeconds: buffer.duration,
                        drumPattern: pattern,
                      }
                    : c
                ),
              }
            : t
        ),
      }));
      setEditingDrumClip(null);
      restartIfPlaying();
      showToast(`Updated "${pattern.name}"!`);
      return;
    }

    addBufferClipToTrack(buffer, {
      name: pattern.name,
      trackId: selectedTrackId,
      startBeat: Math.round(currentBeatRef.current / 4) * 4,
      durationBeats: barsToLoop * 4,
      loopable: true,
      sourceType: 'drum-beat',
      drumPattern: pattern,
    });
    showToast(`Dropped "${pattern.name}" onto track!`);
  };

  // Melody Maker drop / update
  const handleDropMelody = async (
    pattern: MelodyPattern,
    barsToLoop: number,
    editingTarget?: { trackId: string; clipId: string }
  ) => {
    const p = projectRef.current;
    if (!p) return;

    const buffer = await renderMelodyPatternToBuffer(pattern, p.bpm);

    if (editingTarget) {
      const blob = audioBufferToWavBlob(buffer);
      const peaks = extractWaveformPeaks(buffer, 160);
      const assetId = createId('ast');
      const asset: AudioAsset = {
        id: assetId,
        name: pattern.name,
        mimeType: 'audio/wav',
        blob,
        duration: buffer.duration,
        peaks,
        buffer,
      };
      setAssets((prev) => {
        const next = new Map(prev);
        next.set(assetId, asset);
        return next;
      });
      mutateProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === editingTarget.trackId
            ? {
                ...t,
                clips: t.clips.map((c) =>
                  c.id === editingTarget.clipId
                    ? {
                        ...c,
                        name: pattern.name,
                        audioAssetId: assetId,
                        sourceDurationSeconds: buffer.duration,
                        melodyPattern: pattern,
                      }
                    : c
                ),
              }
            : t
        ),
      }));
      setEditingMelodyClip(null);
      restartIfPlaying();
      showToast(`Updated "${pattern.name}"!`);
      return;
    }

    addBufferClipToTrack(buffer, {
      name: pattern.name,
      trackId: selectedTrackId,
      startBeat: Math.round(currentBeatRef.current / 4) * 4,
      durationBeats: barsToLoop * 4,
      loopable: true,
      sourceType: 'melody',
      melodyPattern: pattern,
    });
    showToast(`Dropped "${pattern.name}" onto track!`);
  };

  // Loop Library add
  const handleAddLoop = async (loop: LoopDefinition, preRendered?: AudioBuffer) => {
    const p = projectRef.current;
    if (!p) return;
    const buffer = preRendered ?? (await renderLoopToBuffer(loop, p.bpm));
    const startBeat = Math.round(currentBeatRef.current / 4) * 4;
    addBufferClipToTrack(buffer, {
      name: loop.name,
      trackId: selectedTrackId,
      startBeat,
      durationBeats: loop.bars * 4,
      loopable: loop.loopable,
      sourceType: 'loop',
      loopPresetId: loop.id,
    });
    showToast(`Added "${loop.name}"!`);
  };

  // Synth recording save
  const handleSaveSynthRecording = (buffer: AudioBuffer, name: string, startBeat: number) => {
    addBufferClipToTrack(buffer, {
      name,
      trackId: selectedTrackId,
      startBeat,
      loopable: false,
      sourceType: 'synth',
    });
    showToast(`Recorded "${name}" onto track!`);
  };

  // Mic recording save
  const handleSaveMicBlob = async (blob: Blob, startBeat: number) => {
    try {
      const buffer = await audioEngine.decodeAudioBlob(blob);
      addBufferClipToTrack(buffer, {
        name: `Mic Take ${new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' })}`,
        trackId: selectedTrackId,
        startBeat,
        loopable: false,
        sourceType: 'mic',
      });
      showToast('Mic recording added to track!');
    } catch (err) {
      console.error('Mic decode error:', err);
      showToast('Could not process microphone audio. Try recording a slightly longer clip!');
    }
  };

  // ==================== TRACK & CLIP OPERATIONS ====================

  const handleAddTrack = () => {
    const p = projectRef.current;
    if (!p) return;
    const color = TRACK_COLOR_ORDER[p.tracks.length % TRACK_COLOR_ORDER.length];
    const newTrack: Track = {
      id: createId('trk'),
      name: `Track ${p.tracks.length + 1}`,
      color,
      icon: 'audio',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      effects: { ...DEFAULT_TRACK_EFFECTS },
      clips: [],
    };
    mutateProject((prev) => ({
      ...prev,
      tracks: [...prev.tracks, newTrack],
    }));
    setSelectedTrackId(newTrack.id);
    showToast(`Added "${newTrack.name}"`);
  };

  const handleDeleteTrack = (trackId: string) => {
    const p = projectRef.current;
    if (!p || p.tracks.length <= 1) return;
    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.filter((t) => t.id !== trackId),
    }));
    if (selectedTrackId === trackId) {
      const remaining = p.tracks.find((t) => t.id !== trackId);
      setSelectedTrackId(remaining?.id ?? '');
    }
    if (selectedClip?.trackId === trackId) setSelectedClip(null);
    restartIfPlaying();
  };

  const handleUpdateTrack = (trackId: string, patch: Partial<Track>) => {
    const fxChanged = patch.effects !== undefined;
    mutateProject(
      (prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
      }),
      false
    );
    if (fxChanged) restartIfPlaying();
  };

  const handleMoveClip = (
    fromTrackId: string,
    toTrackId: string,
    clipId: string,
    newStartBeat: number
  ) => {
    mutateProject((prev) => {
      if (fromTrackId === toTrackId) {
        return {
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === fromTrackId
              ? {
                  ...t,
                  clips: t.clips.map((c) =>
                    c.id === clipId ? { ...c, startBeat: Math.max(0, newStartBeat) } : c
                  ),
                }
              : t
          ),
        };
      }
      const sourceTrack = prev.tracks.find((t) => t.id === fromTrackId);
      const moving = sourceTrack?.clips.find((c) => c.id === clipId);
      if (!moving) return prev;
      const movedClip = { ...moving, startBeat: Math.max(0, newStartBeat) };
      return {
        ...prev,
        tracks: prev.tracks.map((t) => {
          if (t.id === fromTrackId) {
            return { ...t, clips: t.clips.filter((c) => c.id !== clipId) };
          }
          if (t.id === toTrackId) {
            return { ...t, clips: [...t.clips, movedClip] };
          }
          return t;
        }),
      };
    }, false);
    setSelectedTrackId(toTrackId);
    setSelectedClip({ trackId: toTrackId, clipId });
  };

  const handleRecordUndoSnapshot = useCallback(() => {
    const p = projectRef.current;
    if (!p) return;
    setUndoStack((s) => [...s.slice(-29), p]);
    setRedoStack([]);
  }, []);

  const handleResizeClip = (trackId: string, clipId: string, newDurationBeats: number) => {
    const clampedDur = Math.max(0.5, newDurationBeats);
    mutateProject(
      (prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                clips: t.clips.map((c) => {
                  if (c.id !== clipId) return c;
                  const clampedFades = clampClipFadePair(
                    clampedDur,
                    c.fadeInBeats ?? 0,
                    c.fadeOutBeats ?? 0,
                    'both'
                  );
                  return {
                    ...c,
                    durationBeats: clampedDur,
                    fadeInBeats: clampedFades.fadeInBeats,
                    fadeOutBeats: clampedFades.fadeOutBeats,
                  };
                }),
              }
            : t
        ),
      }),
      false
    );
  };

  const handleUpdateClipFades = (
    trackId: string,
    clipId: string,
    fadeInBeats: number,
    fadeOutBeats: number,
    recordUndo = true
  ) => {
    mutateProject(
      (prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                clips: t.clips.map((c) => {
                  if (c.id !== clipId) return c;
                  const clamped = clampClipFadePair(
                    c.durationBeats,
                    fadeInBeats,
                    fadeOutBeats,
                    'both'
                  );
                  return {
                    ...c,
                    fadeInBeats: clamped.fadeInBeats,
                    fadeOutBeats: clamped.fadeOutBeats,
                  };
                }),
              }
            : t
        ),
      }),
      recordUndo
    );
    if (recordUndo) {
      restartIfPlaying();
    }
  };

  const handleDuplicateClip = (trackId: string, clipId: string) => {
    const p = projectRef.current;
    if (!p) return;
    const track = p.tracks.find((t) => t.id === trackId);
    const clip = track?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const copy: Clip = {
      ...clip,
      id: createId('clip'),
      startBeat: clip.startBeat + clip.durationBeats,
    };
    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === trackId ? { ...t, clips: [...t.clips, copy] } : t
      ),
    }));
    setSelectedClip({ trackId, clipId: copy.id });
    restartIfPlaying();
  };

  const handleSplitClipAtPlayhead = (trackId: string, clipId: string) => {
    const p = projectRef.current;
    if (!p) return;
    const track = p.tracks.find((t) => t.id === trackId);
    const clip = track?.clips.find((c) => c.id === clipId);
    if (!clip) return;

    const splitBeat = currentBeatRef.current;
    if (splitBeat <= clip.startBeat + 0.25 || splitBeat >= clip.startBeat + clip.durationBeats - 0.25) {
      return;
    }

    const leftDur = splitBeat - clip.startBeat;
    const rightDur = clip.durationBeats - leftDur;
    const leftClip: Clip = {
      ...clip,
      durationBeats: leftDur,
      fadeInBeats: Math.min(clip.fadeInBeats ?? 0, leftDur),
      fadeOutBeats: 0,
    };
    const rightOffset = clip.loopable
      ? (clip.offsetSeconds + beatsToSeconds(leftDur, p.bpm)) % Math.max(0.1, clip.sourceDurationSeconds)
      : clip.offsetSeconds + beatsToSeconds(leftDur, p.bpm);

    const rightClip: Clip = {
      ...clip,
      id: createId('clip'),
      startBeat: splitBeat,
      durationBeats: rightDur,
      offsetSeconds: rightOffset,
      loopable: false,
      fadeInBeats: 0,
      fadeOutBeats: Math.min(clip.fadeOutBeats ?? 0, rightDur),
    };

    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === trackId
          ? {
              ...t,
              clips: t.clips.flatMap((c) => (c.id === clipId ? [leftClip, rightClip] : [c])),
            }
          : t
      ),
    }));
    setSelectedClip({ trackId, clipId: rightClip.id });
    restartIfPlaying();
    showToast('Split clip at playhead!');
  };

  const handleToggleClipLoop = (trackId: string, clipId: string) => {
    mutateProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === trackId
          ? {
              ...t,
              clips: t.clips.map((c) =>
                c.id === clipId ? { ...c, loopable: !c.loopable } : c
              ),
            }
          : t
      ),
    }));
    restartIfPlaying();
  };

  // ==================== PROJECT HUB OPERATIONS ====================

  const handleCreateFromTemplate = async (templateId: StarterTemplateId, name: string) => {
    stopPlayback(0);
    const created = await buildStarterProject(templateId, name);
    const map = new Map<string, AudioAsset>();
    created.assets.forEach((a) => map.set(a.id, a));
    setProject(created.project);
    setAssets(map);
    setSelectedTrackId(created.project.tracks[0]?.id ?? '');
    setSelectedClip(null);
    setUndoStack([]);
    setRedoStack([]);
    await saveProjectToLibrary(created.project, map);
    await refreshProjectList();
    setSaveStatus('saved');
    showToast(`Started "${created.project.name}"!`);
  };

  const handleOpenSavedProject = async (projectId: string) => {
    stopPlayback(0);
    const loaded = await loadProjectFromLibrary(projectId);
    if (!loaded) return;
    const decoded = await decodeMissingAssets(loaded.assets);
    setProject(loaded.project);
    setAssets(decoded);
    setSelectedTrackId(loaded.project.tracks[0]?.id ?? '');
    setSelectedClip(null);
    setUndoStack([]);
    setRedoStack([]);
    setSaveStatus('saved');
    showToast(`Opened "${loaded.project.name}"!`);
  };

  const handleDeleteSavedProject = async (projectId: string) => {
    await deleteProjectFromLibrary(projectId);
    await refreshProjectList();
    showToast('Deleted project from library.');
  };

  const handleExportProjectFile = async () => {
    if (!project) return;
    const { blob, filename } = await serializeProjectToFile(project, assets);
    triggerBlobDownload(blob, filename);
    showToast(`Downloaded backup "${filename}"!`);
  };

  const handleImportProjectFile = async (file: File) => {
    stopPlayback(0);
    const parsed = await parseProjectFile(file);
    const decoded = await decodeMissingAssets(parsed.assets);
    // Assign fresh ID if colliding or keep same so user can open smoothly
    const loadedProj: Project = { ...parsed.project, updatedAt: Date.now() };
    setProject(loadedProj);
    setAssets(decoded);
    setSelectedTrackId(loadedProj.tracks[0]?.id ?? '');
    setSelectedClip(null);
    setUndoStack([]);
    setRedoStack([]);
    await saveProjectToLibrary(loadedProj, decoded);
    await refreshProjectList();
    setSaveStatus('saved');
    showToast(`Loaded "${loadedProj.name}"!`);
  };

  // ==================== RENDER ====================

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[#080a14] flex flex-col items-center justify-center gap-4 text-center p-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-400 via-fuchsia-500 to-purple-600 animate-pulse shadow-[0_0_35px_rgba(0,245,255,0.5)]" />
        <div className="text-xl font-black tracking-wide bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-lime-300 bg-clip-text text-transparent">
          NEONBEAT DJ STUDIO
        </div>
        <div className="text-sm font-semibold text-slate-400">{loadingMsg}</div>
      </div>
    );
  }

  const selectedTrack =
    project.tracks.find((t) => t.id === selectedTrackId) ?? project.tracks[0];

  const selectedClipForFx = (() => {
    if (!selectedClip) return null;
    const tr = project.tracks.find((t) => t.id === selectedClip.trackId);
    const cl = tr?.clips.find((c) => c.id === selectedClip.clipId);
    return tr && cl ? { trackId: tr.id, clip: cl } : null;
  })();

  const DOCK_TABS: Array<{
    id: DockTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { id: 'beats', label: 'Beat Maker', icon: Drum, accent: 'text-cyan-300 border-cyan-400 bg-cyan-500/15' },
    { id: 'melody', label: 'Melody Maker', icon: Music, accent: 'text-amber-300 border-amber-400 bg-amber-500/15' },
    { id: 'loops', label: 'Loop Library', icon: Library, accent: 'text-lime-300 border-lime-400 bg-lime-500/15' },
    { id: 'synth', label: 'Synth Keys', icon: Keyboard, accent: 'text-purple-300 border-purple-400 bg-purple-500/15' },
    { id: 'mic', label: 'Mic Record', icon: Mic, accent: 'text-rose-300 border-rose-400 bg-rose-500/15' },
    { id: 'fx', label: 'Track FX', icon: Sparkles, accent: 'text-fuchsia-300 border-fuchsia-400 bg-fuchsia-500/15' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-[#080a14] text-slate-100 overflow-hidden">
      {/* Hidden Audio File Import Input */}
      <input
        ref={importInputRef}
        type="file"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportAudioFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* TOP TRANSPORT & PROJECT BAR */}
      <TopBar
        projectName={project.name}
        onRenameProject={(name) => mutateProject((p) => ({ ...p, name }))}
        bpm={project.bpm}
        onChangeBpm={(bpm) => {
          mutateProject((p) => ({ ...p, bpm }), false);
          restartIfPlaying();
        }}
        isPlaying={isPlaying}
        isRecording={isRecordingMic}
        loopEnabled={project.loopEnabled}
        currentBeat={currentBeat}
        masterVolume={project.masterVolume}
        onChangeMasterVolume={(masterVolume) =>
          mutateProject((p) => ({ ...p, masterVolume }), false)
        }
        onTogglePlay={togglePlayback}
        onStop={() => stopPlayback(0)}
        onRewind={() => {
          setCurrentBeat(0);
          if (isPlaying) startPlaybackFrom(0);
        }}
        onToggleLoop={() =>
          mutateProject((p) => ({ ...p, loopEnabled: !p.loopEnabled }))
        }
        onQuickRecord={() => {
          setActiveTab('mic');
          setDockOpen(true);
        }}
        onSave={() => void handleSaveProject(false)}
        saveStatus={saveStatus}
        onOpenProjects={() => {
          void refreshProjectList();
          setShowProjectsModal(true);
        }}
        onOpenExport={() => setShowExportModal(true)}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      {/* MULTI-TRACK TIMELINE WORKSPACE */}
      <Timeline
        project={project}
        assets={assets}
        currentBeat={currentBeat}
        selectedTrackId={selectedTrack.id}
        selectedClip={selectedClip}
        snapEnabled={snapEnabled}
        pixelsPerBeat={pixelsPerBeat}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        onChangeZoom={setPixelsPerBeat}
        onSeek={(beat) => {
          setCurrentBeat(beat);
          if (isPlaying) startPlaybackFrom(beat);
        }}
        onUpdateLoopRange={(loopStartBeat, loopEndBeat) =>
          mutateProject((p) => ({ ...p, loopStartBeat, loopEndBeat }), false)
        }
        onSelectTrack={(id) => setSelectedTrackId(id)}
        onSelectClip={setSelectedClip}
        onUpdateTrack={handleUpdateTrack}
        onAddTrack={handleAddTrack}
        onDeleteTrack={handleDeleteTrack}
        onOpenFxForTrack={(trackId) => {
          setSelectedTrackId(trackId);
          setActiveTab('fx');
          setDockOpen(true);
        }}
        onMoveClip={handleMoveClip}
        onResizeClip={handleResizeClip}
        onUpdateClipFades={handleUpdateClipFades}
        onRecordUndoSnapshot={handleRecordUndoSnapshot}
        onCommitClipChange={restartIfPlaying}
        onDuplicateClip={handleDuplicateClip}
        onSplitClipAtPlayhead={handleSplitClipAtPlayhead}
        onToggleClipLoop={handleToggleClipLoop}
        onDeleteClip={handleDeleteClip}
        onEditDrumClip={(trackId, clip) => {
          if (clip.drumPattern) {
            setEditingDrumClip({ trackId, clipId: clip.id, pattern: clip.drumPattern });
            setActiveTab('beats');
            setDockOpen(true);
          }
        }}
        onEditMelodyClip={(trackId, clip) => {
          if (clip.melodyPattern) {
            setEditingMelodyClip({ trackId, clipId: clip.id, pattern: clip.melodyPattern });
            setActiveTab('melody');
            setDockOpen(true);
          }
        }}
        onDropAudioFiles={(files, trackId, dropBeat) =>
          void handleImportAudioFiles(files, trackId, dropBeat)
        }
        onTriggerImportAudio={() => importInputRef.current?.click()}
      />

      {/* BOTTOM CREATIVE STUDIO DOCK */}
      <section className="shrink-0 bg-[#0b0f20] border-t border-cyan-500/25 flex flex-col z-30">
        {/* Dock Tab Selector Bar */}
        <div className="h-11 px-3 flex items-center justify-between gap-2 bg-[#090d1b] border-b border-slate-800/90">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {DOCK_TABS.map((t) => {
              const Icon = t.icon;
              const active = dockOpen && activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    if (activeTab === t.id && dockOpen) {
                      setDockOpen(false);
                    } else {
                      setActiveTab(t.id);
                      setDockOpen(true);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer shrink-0 ${
                    active
                      ? t.accent
                      : 'bg-[#121830] border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.id === 'mic' && isRecordingMic && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-[11px] font-semibold text-slate-400">
              Active Track: <strong className="text-cyan-300">{selectedTrack.name}</strong>
            </span>
            <button
              onClick={() => setDockOpen((o) => !o)}
              title={dockOpen ? 'Hide Studio Dock' : 'Show Studio Dock'}
              className="p-1.5 rounded-lg bg-[#141a33] hover:bg-[#1e284c] text-slate-300 cursor-pointer"
            >
              {dockOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Active Tool Panel */}
        {dockOpen && (
          <div className="h-[268px] overflow-hidden">
            {activeTab === 'beats' && (
              <BeatMakerDrawer
                bpm={project.bpm}
                editingClip={editingDrumClip}
                onDropBeat={(pat, bars, editTarget) => void handleDropBeat(pat, bars, editTarget)}
                onCancelEdit={() => setEditingDrumClip(null)}
              />
            )}

            {activeTab === 'melody' && (
              <MelodyMakerDrawer
                bpm={project.bpm}
                editingClip={editingMelodyClip}
                onDropMelody={(pat, bars, editTarget) => void handleDropMelody(pat, bars, editTarget)}
                onCancelEdit={() => setEditingMelodyClip(null)}
              />
            )}

            {activeTab === 'loops' && (
              <LoopLibraryDrawer
                bpm={project.bpm}
                onAddLoopToTrack={handleAddLoop}
              />
            )}

            {activeTab === 'synth' && (
              <SynthKeyboardDrawer
                bpm={project.bpm}
                selectedTrackName={selectedTrack.name}
                currentBeat={currentBeat}
                onStartBackgroundPlayback={() => startPlaybackFrom(currentBeatRef.current)}
                onStopBackgroundPlayback={() => stopPlayback()}
                onSaveSynthRecording={handleSaveSynthRecording}
              />
            )}

            {activeTab === 'mic' && (
              <MicRecorderDrawer
                bpm={project.bpm}
                selectedTrackName={selectedTrack.name}
                isRecording={isRecordingMic}
                onRecordingStateChange={setIsRecordingMic}
                currentBeat={currentBeat}
                onStartBackgroundPlayback={() => startPlaybackFrom(currentBeatRef.current)}
                onStopBackgroundPlayback={() => stopPlayback()}
                onSaveMicBlob={handleSaveMicBlob}
                onOpenFx={() => setActiveTab('fx')}
              />
            )}

            {activeTab === 'fx' && (
              <TrackFxDrawer
                track={selectedTrack}
                bpm={project.bpm}
                selectedClip={selectedClipForFx}
                onUpdateEffects={(effects: TrackEffects) =>
                  handleUpdateTrack(selectedTrack.id, { effects })
                }
                onUpdatePan={(pan: number) => handleUpdateTrack(selectedTrack.id, { pan })}
                onUpdateClipFades={handleUpdateClipFades}
                onRecordUndoSnapshot={handleRecordUndoSnapshot}
                onCommitClipChange={restartIfPlaying}
                onSelectClip={(sel) => {
                  setSelectedTrackId(sel.trackId);
                  setSelectedClip(sel);
                }}
              />
            )}
          </div>
        )}
      </section>

      {/* MODALS */}
      {showProjectsModal && (
        <ProjectsModal
          currentProjectId={project.id}
          currentProjectName={project.name}
          savedProjects={savedProjects}
          onClose={() => setShowProjectsModal(false)}
          onCreateFromTemplate={handleCreateFromTemplate}
          onOpenProject={handleOpenSavedProject}
          onDeleteProject={handleDeleteSavedProject}
          onExportProjectFile={handleExportProjectFile}
          onImportProjectFile={handleImportProjectFile}
        />
      )}

      {showExportModal && (
        <ExportModal
          project={project}
          assets={assets}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* NEON TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-16 right-5 z-50 px-4 py-2.5 rounded-2xl bg-[#111833]/95 border border-cyan-400/70 text-cyan-100 text-xs font-extrabold shadow-[0_0_25px_rgba(0,245,255,0.45)] pointer-events-none">
          ⚡ {toast}
        </div>
      )}
    </div>
  );
}

export default App;

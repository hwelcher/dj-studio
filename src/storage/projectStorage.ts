import type { AudioAsset, Project, ProjectSummary } from '../types/studio';
import { base64ToBlob, blobToBase64 } from '../audio/wavUtils';

const DB_NAME = 'NeonBeatStudioDB';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';

interface StoredAssetRecord {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  blob: Blob;
  duration: number;
  peaks: number[];
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        const assetStore = db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
        assetStore.createIndex('projectId', 'projectId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getReferencedAssetIds(project: Project): Set<string> {
  const ids = new Set<string>();
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      ids.add(clip.audioAssetId);
    }
  }
  return ids;
}

export async function listSavedProjects(): Promise<ProjectSummary[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.getAll();
    req.onsuccess = () => {
      const projects = (req.result as Project[]) || [];
      const summaries: ProjectSummary[] = projects
        .map((p) => ({
          id: p.id,
          name: p.name,
          bpm: p.bpm,
          trackCount: p.tracks.length,
          clipCount: p.tracks.reduce((sum, t) => sum + t.clips.length, 0),
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(summaries);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToLibrary(
  project: Project,
  assets: Map<string, AudioAsset>
): Promise<void> {
  const db = await openDB();
  const referencedIds = getReferencedAssetIds(project);
  const updatedProject: Project = { ...project, updatedAt: Date.now() };

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_ASSETS], 'readwrite');
    const projStore = tx.objectStore(STORE_PROJECTS);
    const assetStore = tx.objectStore(STORE_ASSETS);

    projStore.put(updatedProject);

    // Save all referenced assets for this project
    for (const assetId of referencedIds) {
      const asset = assets.get(assetId);
      if (!asset) continue;
      const record: StoredAssetRecord = {
        id: `${project.id}::${asset.id}`,
        projectId: project.id,
        name: asset.name,
        mimeType: asset.mimeType,
        blob: asset.blob,
        duration: asset.duration,
        peaks: asset.peaks,
      };
      assetStore.put(record);
    }

    // Clean up orphaned assets belonging to this project that are no longer referenced
    const index = assetStore.index('projectId');
    const cursorReq = index.openCursor(IDBKeyRange.only(project.id));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const rec = cursor.value as StoredAssetRecord;
        const rawAssetId = rec.id.startsWith(`${project.id}::`)
          ? rec.id.slice(project.id.length + 2)
          : rec.id;
        if (!referencedIds.has(rawAssetId)) {
          cursor.delete();
        }
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjectFromLibrary(
  projectId: string
): Promise<{ project: Project; assets: AudioAsset[] } | null> {
  const db = await openDB();

  const project = await new Promise<Project | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(projectId);
    req.onsuccess = () => resolve(req.result as Project | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!project) return null;

  const assetRecords = await new Promise<StoredAssetRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const index = tx.objectStore(STORE_ASSETS).index('projectId');
    const req = index.getAll(IDBKeyRange.only(projectId));
    req.onsuccess = () => resolve((req.result as StoredAssetRecord[]) || []);
    req.onerror = () => reject(req.error);
  });

  const assets: AudioAsset[] = assetRecords.map((rec) => {
    const rawId = rec.id.startsWith(`${projectId}::`)
      ? rec.id.slice(projectId.length + 2)
      : rec.id;
    return {
      id: rawId,
      name: rec.name,
      mimeType: rec.mimeType,
      blob: rec.blob,
      duration: rec.duration,
      peaks: rec.peaks,
    };
  });

  return { project, assets };
}

export async function deleteProjectFromLibrary(projectId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_ASSETS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
    const index = tx.objectStore(STORE_ASSETS).index('projectId');
    const cursorReq = index.openCursor(IDBKeyRange.only(projectId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ==================== PORTABLE .DJPROJ FILE EXPORT / IMPORT ====================

interface PortableProjectFile {
  format: 'neonbeat-djproj';
  version: 1;
  project: Project;
  assets: Array<{
    id: string;
    name: string;
    mimeType: string;
    duration: number;
    peaks: number[];
    dataBase64: string;
  }>;
}

export async function serializeProjectToFile(
  project: Project,
  assets: Map<string, AudioAsset>
): Promise<{ blob: Blob; filename: string }> {
  const referencedIds = getReferencedAssetIds(project);
  const packedAssets: PortableProjectFile['assets'] = [];

  for (const id of referencedIds) {
    const asset = assets.get(id);
    if (!asset) continue;
    const dataBase64 = await blobToBase64(asset.blob);
    packedAssets.push({
      id: asset.id,
      name: asset.name,
      mimeType: asset.mimeType,
      duration: asset.duration,
      peaks: asset.peaks,
      dataBase64,
    });
  }

  const payload: PortableProjectFile = {
    format: 'neonbeat-djproj',
    version: 1,
    project,
    assets: packedAssets,
  };

  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json' });
  const safeName =
    project.name
      .trim()
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .replace(/\s+/g, '_') || 'NeonBeat_Project';

  return { blob, filename: `${safeName}.djproj` };
}

export async function parseProjectFile(
  file: File
): Promise<{ project: Project; assets: AudioAsset[] }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as PortableProjectFile;

  if (parsed?.format !== 'neonbeat-djproj' || !parsed.project || !Array.isArray(parsed.assets)) {
    throw new Error('This file is not a valid NeonBeat (.djproj) project file.');
  }

  const assets: AudioAsset[] = parsed.assets.map((a) => ({
    id: a.id,
    name: a.name,
    mimeType: a.mimeType || 'audio/wav',
    blob: base64ToBlob(a.dataBase64, a.mimeType || 'audio/wav'),
    duration: a.duration,
    peaks: a.peaks || [],
  }));

  return {
    project: parsed.project,
    assets,
  };
}

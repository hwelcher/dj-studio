import type { AudioAsset, Project, Track } from '../types/studio';
import { createId, DEFAULT_TRACK_EFFECTS, secondsToBeats } from '../types/studio';
import { LOOP_LIBRARY, renderLoopToBuffer } from '../audio/loopLibrary';
import { audioBufferToWavBlob, extractWaveformPeaks } from '../audio/wavUtils';

export type StarterTemplateId = 'neon-jam' | 'hiphop-lab' | 'blank';

export interface StarterTemplateMeta {
  id: StarterTemplateId;
  name: string;
  emoji: string;
  description: string;
  bpm: number;
  accent: string;
}

export const STARTER_TEMPLATES: StarterTemplateMeta[] = [
  {
    id: 'neon-jam',
    name: 'Neon Party Jam',
    emoji: '🚀',
    description: 'Ready-to-play EDM beat, cyber bass & starlight melody to remix right away!',
    bpm: 122,
    accent: 'from-cyan-500/25 to-fuchsia-500/25 border-cyan-400/50',
  },
  {
    id: 'hiphop-lab',
    name: 'Hip-Hop Beat Lab',
    emoji: '🎧',
    description: 'Bouncy street drums, 808 sub bass & room to record your own vocals!',
    bpm: 98,
    accent: 'from-purple-500/25 to-amber-500/25 border-purple-400/50',
  },
  {
    id: 'blank',
    name: 'Blank Studio',
    emoji: '✨',
    description: '4 fresh empty tracks — start from scratch with your own beats & ideas.',
    bpm: 118,
    accent: 'from-lime-500/20 to-cyan-500/20 border-lime-400/40',
  },
];

function makeBaseTrack(
  name: string,
  color: Track['color'],
  icon: Track['icon'],
  volume = 0.85
): Track {
  return {
    id: createId('trk'),
    name,
    color,
    icon,
    volume,
    pan: 0,
    muted: false,
    solo: false,
    effects: { ...DEFAULT_TRACK_EFFECTS },
    clips: [],
  };
}

export async function buildStarterProject(
  templateId: StarterTemplateId,
  customName?: string
): Promise<{ project: Project; assets: AudioAsset[] }> {
  const now = Date.now();
  const assets: AudioAsset[] = [];

  if (templateId === 'blank') {
    const project: Project = {
      id: createId('proj'),
      name: customName?.trim() || 'My Awesome Song',
      bpm: 118,
      totalBeats: 64,
      loopEnabled: false,
      loopStartBeat: 0,
      loopEndBeat: 16,
      masterVolume: 0.9,
      tracks: [
        makeBaseTrack('Drums', 'cyan', 'drums', 0.9),
        makeBaseTrack('Bass', 'purple', 'bass', 0.85),
        makeBaseTrack('Synth Lead', 'magenta', 'synth', 0.8),
        makeBaseTrack('My Vocals', 'lime', 'mic', 0.95),
      ],
      createdAt: now,
      updatedAt: now,
    };
    return { project, assets };
  }

  const bpm = templateId === 'neon-jam' ? 122 : 98;
  const loopSpecs =
    templateId === 'neon-jam'
      ? [
          { loopId: 'beat-cyber-4x4', trackName: 'Cyber Drums', color: 'cyan' as const, icon: 'drums' as const, startBeat: 0, durBeats: 32, vol: 0.9 },
          { loopId: 'bass-neon-pulse', trackName: 'Neon Bass', color: 'purple' as const, icon: 'bass' as const, startBeat: 0, durBeats: 32, vol: 0.82 },
          { loopId: 'melody-starlight', trackName: 'Starlight Synth', color: 'magenta' as const, icon: 'synth' as const, startBeat: 8, durBeats: 24, vol: 0.78 },
          { loopId: 'fx-epic-riser', trackName: 'DJ FX', color: 'orange' as const, icon: 'fx' as const, startBeat: 0, durBeats: 8, vol: 0.65 },
        ]
      : [
          { loopId: 'beat-boom-bap', trackName: 'Hip-Hop Drums', color: 'cyan' as const, icon: 'drums' as const, startBeat: 0, durBeats: 32, vol: 0.92 },
          { loopId: 'bass-808-bounce', trackName: '808 Sub Bass', color: 'purple' as const, icon: 'bass' as const, startBeat: 0, durBeats: 32, vol: 0.86 },
          { loopId: 'chords-club-stabs', trackName: 'Vibe Chords', color: 'amber' as const, icon: 'synth' as const, startBeat: 8, durBeats: 24, vol: 0.72 },
        ];

  const tracks: Track[] = [];

  for (const spec of loopSpecs) {
    const def = LOOP_LIBRARY.find((l) => l.id === spec.loopId);
    const track = makeBaseTrack(spec.trackName, spec.color, spec.icon, spec.vol);
    if (def) {
      const buffer = await renderLoopToBuffer(def, bpm);
      const blob = audioBufferToWavBlob(buffer);
      const peaks = extractWaveformPeaks(buffer, 140);
      const assetId = createId('ast');
      assets.push({
        id: assetId,
        name: def.name,
        mimeType: 'audio/wav',
        blob,
        duration: buffer.duration,
        peaks,
        buffer,
      });

      const naturalBeats = secondsToBeats(buffer.duration, bpm);
      track.clips.push({
        id: createId('clip'),
        name: def.name,
        audioAssetId: assetId,
        startBeat: spec.startBeat,
        durationBeats: def.loopable ? spec.durBeats : Math.round(naturalBeats * 4) / 4,
        offsetSeconds: 0,
        sourceDurationSeconds: buffer.duration,
        loopable: def.loopable,
        gain: 1,
        sourceType: 'loop',
        loopPresetId: def.id,
      });
    }
    tracks.push(track);
  }

  // Always include a ready-to-record Mic / Vocals track
  tracks.push(makeBaseTrack('My Vocals', 'lime', 'mic', 0.95));

  const project: Project = {
    id: createId('proj'),
    name: customName?.trim() || (templateId === 'neon-jam' ? 'Neon Party Jam' : 'Hip-Hop Beat Lab'),
    bpm,
    totalBeats: 64,
    loopEnabled: true,
    loopStartBeat: 0,
    loopEndBeat: 32,
    masterVolume: 0.9,
    tracks,
    createdAt: now,
    updatedAt: now,
  };

  return { project, assets };
}

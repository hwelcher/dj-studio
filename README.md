# NeonBeat DJ Studio

A browser-based multi-track music & beat-making studio built with React, TypeScript, Tailwind CSS, Vite, and the Web Audio API.

![NeonBeat DJ Studio screenshot](./screenshot.png)

## Prerequisites

- [Node.js](https://nodejs.org/) (v20.19+ or v22.12+ required) and `npm`
- A modern desktop browser (Chrome or Edge recommended for Web Audio and IndexedDB support)

## Getting Started

1. **Clone the repository:**

   ```bash
   git clone git@github.com:hwelcher/dj-studio.git
   cd dj-studio
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Start the development server:**

   ```bash
   npm run dev
   ```

4. **Open the studio in your browser:**

   Visit **`http://localhost:5178`**

> **Note on Port `5178` & Saved Projects**  
> Saved projects are stored locally in your browser's IndexedDB (`NeonBeatStudioDB`), which is tied to the exact URL and port (`http://localhost:5178`). `vite.config.ts` pins port `5178` with `strictPort: true` so your saved projects always load consistently.  
>
> If port `5178` is already in use, stop the conflicting process first rather than switching ports. You can also download portable backups anytime using **Projects → Save .djproj File**.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite dev server on `http://localhost:5178` |
| `npm run build` | Type-checks with TypeScript and builds the production bundle to `dist/` |
| `npm run preview` | Serves the built `dist/` bundle locally |

## Studio Tools

- **Beat Maker** — 16-step drum sequencer with presets, `Surprise!` generator, and re-editable timeline clips.
- **Melody Maker** — Scale-locked 8-note × 16-step grid for **Grand Piano**, **Electric Piano**, **Neon Synth**, **Sub Bass**, **Pluck Guitar**, **Bell Chimes**, **Dream Pad**, and **8-Bit Arcade**, with polyphonic chords, presets, and re-editable timeline clips.
- **Loop Library** — Ready-made instrumental and rhythmic loops synced to your project BPM.
- **Synth Keys** — Playable 2-octave live keyboard (mouse or computer keys `A–K` / `W–U`) with count-in recording.
- **Mic Record** — Record vocals or live instruments directly onto a track (with optional play-along).
- **Track FX** — Per-track echo, reverb, bass boost, filter presets, voice FX, and stereo pan.
- **Import & Export** — Drag-and-drop MP3/WAV files onto tracks, back up/restore `.djproj` project files, and export finished mixes to WAV or MP3.

## Keyboard Shortcuts

- **`Space`** — Play / Pause
- **`Ctrl / Cmd + S`** — Save project
- **`Ctrl / Cmd + Z`** — Undo
- **`Ctrl / Cmd + Y` or `Ctrl / Cmd + Shift + Z`** — Redo
- **`Delete` / `Backspace`** — Delete selected clip

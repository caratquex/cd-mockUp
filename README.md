# CD Jewel Case Studio

An interactive **3D CD jewel case mockup app** that runs right in your browser. Drop your album artwork onto the case, adjust materials and studio lighting, pose the lid/booklet/disc, and export crisp high-resolution PNG mockups — no Photoshop or Blender needed.

**Live demo:** [https://cd-mockup-two.vercel.app](https://cd-mockup-two.vercel.app)

> **Privacy:** Everything runs locally in your browser. Your artwork, projects, and settings are saved inside your browser's IndexedDB and are never uploaded to a server.

---

## How It Works

```text
Your Artwork (upload, drag & drop, paste, or linked folder)
        │
        ▼
  7 Print-Accurate Slots (auto-detects 3 mm bleed & obi strip size)
        │
        ▼
  Real-Time 3D CD Jewel Case (Three.js + Blender GLB + Studio HDRI)
        │
        ▼
  Export 2× / 4× PNG  (saved as cd-mockup-YYYYMMDD-HHMMSS.png)
```

1. **You add artwork** to any of the 7 print slots (front cover, inside cover, booklet spread, back inlay, under-disc tray, CD disc face, or obi strip).
2. **The app fits it automatically** using real-world print dimensions (in millimeters, calibrated for 350 ppi PSD exports with 3 mm bleed). If your image matches a standard bleed size, it detects and trims the bleed automatically.
3. **You style and pose the 3D case** — open the lid, slide out the booklet, lift the disc, change paper stock / tray color / disc ink, switch lighting rooms, or rotate the light angle.
4. **Your work saves automatically** inside your browser, organized into separate projects.
5. **You export a PNG** at `2×` or `4×` resolution with one click (or `Ctrl+S` / `Cmd+S`).

---

## Features

### 7 Print-Accurate Artwork Slots

| Slot | Trim Size | Bleed | Reference File Name (350 ppi) |
| --- | --- | --- | --- |
| **Front** (Cover) | `121 × 119.5 mm` | 3 mm | `jacket_2P(1P,outside).psd` (`1750 × 1729 px`) |
| **Inside** (Front lid inside) | `121 × 119.5 mm` | 3 mm | `jacket_2P(2P,inside).psd` (`1750 × 1729 px`) |
| **Booklet** (Inner spread) | `242 × 119.5 mm` | 3 mm | `jacket_2P3P(inside).psd` (`3417 × 1729 px`) |
| **Back** (Rear inlay outside) | `150 × 117.5 mm` | 3 mm | `backoutside.psd` (`2150 × 1702 px`) |
| **Tray** (Under-disc inside) | `150 × 117.5 mm` | 3 mm | `backinside.psd` (`2150 × 1702 px`) |
| **Disc** (CD label) | `Ø120 mm` | 0 mm | `04 Disc Face.svg` (`1654 × 1654 px`) |
| **Obi** (Spine strip) | `40.5 / 55.5 / 70.5 × 120 mm` | 3 mm | `15/15`, `15/30`, or `30/30` (auto-detected) |

Each layer can also be **toggled visible/hidden** or **cleared** individually.

### Ways to Load Artwork
- **Upload button** on each layer in the floating panel
- **Drag & drop** an image file directly onto the 3D scene (loads into the active layer)
- **Clipboard paste** (`Ctrl+V` / `Cmd+V`) straight into the active layer
- **Link local folder** (Chromium File System Access API) — point a project to a folder on your computer and the app automatically maps files to slots by filename (e.g. `front`/`cover`, `back`/`rear`, `tray`, `disc`/`cd`, `booklet`/`spread`, `obi`, or `01_`–`05_` / PSD names) and refreshes them with 1-click **Sync**

### Fit & Crop Controls
- **Fit mode:** `Cover`, `Contain`, or `Stretch`
- **Scale, Offset X, Offset Y** sliders for fine positioning
- **Auto-bleed detection** for 3 mm print bleed exports (and automatic obi width detection between `15/15`, `15/30`, and `30/30`)

### Case Pose & Animation
- **Open** — swing the jewel case lid open/closed
- **Disc** — lift the CD off the tray hub
- **Booklet** — slide the unfolded booklet out of the lid
- **Spin** — toggle smooth auto-rotation

### Physical Materials
- **Paper stock:** `Silk`, `Gloss`, or `Matte`
- **Disc ink:** `White` (opaque base) or `Metallic` (lets foil/silver sheen show through)
- **Tray color:** `Clear`, `Black`, or `White`
- **Obi strip:** `Off`, `15/15`, `15/30`, or `30/30`

### Studio Lighting & Rooms
- **Room presets:** `Studio`, `Daylight`, or `Dark` (each with a procedural Float32 studio HDRI and matching backdrop/contact shadows)
- **Light** — adjust overall brightness/exposure
- **Angle** — rotate the HDRI and key light around the case

### Multi-Project Workspace
- First-time visitors start with the built-in **Reference Guide** mockup (`SHIN SEKAI` `SSN-003`) pre-loaded across all 7 slots with print trim specs and shortcut notes; reload a fresh **Reference guide** project anytime from the project switcher
- Create, switch, rename, and delete multiple mockup projects from the top of the panel
- Every project keeps its own artwork images, fit/crop settings, poses, materials, lighting, and optional linked folder

---

## Keyboard Shortcuts & Camera Views

| Key | Action |
| --- | --- |
| `Space` | Open / close jewel case lid |
| `1` | Camera: Front Hero |
| `2` | Camera: 3/4 Isometric (default) |
| `3` | Camera: Spine + Obi close-up |
| `4` | Camera: Open Flatlay |
| `5` | Camera: Back + Spines |
| `R` | Reset camera |
| `A` | Toggle auto-rotate |
| `H` or `Tab` | Show / hide the control panel |
| `Ctrl+V` / `Cmd+V` | Paste image from clipboard into active layer |
| `Ctrl+S` / `Cmd+S` | Export PNG (`2×` or `4×`) |

Use your mouse/trackpad to orbit, zoom, and pan around the 3D scene.

---

## Run Locally

### Requirements
- **Node.js** 18+ (npm included)
- Optional: **Blender 5.1** (only needed if you want to regenerate the 3D model)

### Setup
```bash
npm install
npm run dev
```
Open `http://localhost:5173`.

### Useful Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local dev server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Type-check and build production bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` folder locally |
| `npm run build:model` | Rebuild `public/models/jewel-case.glb` from `scripts/build_jewel_case.py` in Blender |
| `npm run verify:glb` | Verify the exported GLB mesh names and structure |

---

## Project Structure

```text
├── public/
│   └── models/
│       └── jewel-case.glb          # Pre-built 3D CD jewel case model
├── scripts/
│   ├── build_jewel_case.py         # Blender script that generates jewel-case.glb
│   └── verify_glb.mjs              # Checks GLB meshes/integrity
└── src/
    ├── App.tsx                     # Root layout, hooks, and toast notifications
    ├── config/
    │   └── slots.ts                # Slot dimensions, obi variants, bleed detection
    ├── store/
    │   └── useMockupStore.ts       # App state (Zustand)
    ├── services/
    │   ├── projectStorage.ts       # IndexedDB storage for projects, blobs & handles
    │   ├── projectManager.ts       # Create, switch, rename, delete & sync projects
    │   └── localFolderSync.ts      # File System Access API folder scanning & matching
    ├── hooks/
    │   ├── useTexturePersistence.ts # Auto-saves changes to the active project
    │   ├── useClipboardPaste.ts    # Drag/drop & clipboard image ingestion
    │   ├── useKeyboardShortcuts.ts # Keyboard controls & camera hotkeys
    │   └── useExportPng.ts         # 2× / 4× PNG export trigger & filename formatting
    └── components/
        ├── canvas/
        │   ├── Scene.tsx           # R3F canvas, lighting rooms, camera presets, shadows
        │   ├── JewelCase.tsx       # Loads GLB, binds textures, animates lid/disc/booklet
        │   ├── Materials.ts        # Procedural PBR materials & canvas texture compositing
        │   └── StudioHdri.ts       # Procedural studio HDRI environment maps
        └── ui/
            └── FloatingPanel.tsx   # Project switcher, folder sync, layers & controls UI
```

---

## Tech Stack

- **UI:** React 19, TypeScript, Tailwind CSS v4, Lucide icons
- **3D Rendering:** Three.js, React Three Fiber, Drei
- **State & Storage:** Zustand, `idb-keyval` (IndexedDB), File System Access API
- **Build & Hosting:** Vite 6, Vercel (auto-deploys from `main`)
- **3D Asset Pipeline:** Blender 5.1 Python script (`scripts/build_jewel_case.py`)

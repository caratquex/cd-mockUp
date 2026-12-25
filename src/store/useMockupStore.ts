import { create } from 'zustand';
import {
  CD_SLOTS,
  detectShinSekaiBleed,
  type DiscInkMode,
  type FitMode,
  type ObiVariant,
  type PaperStock,
  type SlotId,
  type TrayColor,
} from '../config/slots';
import type { ProjectMeta } from '../services/projectStorage';

export interface SlotTransform {
  fit: FitMode;
  scale: number;
  offsetX: number;
  offsetY: number;
  trimBleed: boolean;
}

export interface SlotData extends SlotTransform {
  blob: Blob | null;
  previewUrl: string | null;
  naturalWidth: number;
  naturalHeight: number;
  autoBleedDetected: boolean;
  visible: boolean;
  fileName: string | null;
  revision: number;
}

export type RoomLightingPreset = 'studio' | 'daylight' | 'dark';

export interface PersistedSettings {
  lidOpen: number;
  discLift: number;
  bookletSlide: number;
  paperStock: PaperStock;
  discInk: DiscInkMode;
  trayColor: TrayColor;
  obiVariant: ObiVariant;
  roomPreset: RoomLightingPreset;
  lightBrightness: number;
  lightAngle: number;
  autoRotate: boolean;
  exportScale: 2 | 4;
  activeSlot: SlotId;
  transforms: Record<
    SlotId,
    SlotTransform & {
      autoBleedDetected: boolean;
      naturalWidth: number;
      naturalHeight: number;
      visible?: boolean;
      fileName?: string | null;
    }
  >;
}

export type CameraPresetId = 1 | 2 | 3 | 4 | 5 | 'reset';

interface MockupState {
  activeSlot: SlotId;
  hoveredSlot: SlotId | null;
  selectionPulse: { slot: SlotId; at: number } | null;
  slots: Record<SlotId, SlotData>;

  lidOpen: number;
  discLift: number;
  bookletSlide: number;
  paperStock: PaperStock;
  discInk: DiscInkMode;
  trayColor: TrayColor;
  obiVariant: ObiVariant;
  roomPreset: RoomLightingPreset;
  lightBrightness: number;
  lightAngle: number;
  autoRotate: boolean;

  exportScale: 2 | 4;
  isExporting: boolean;
  uiVisible: boolean;
  cameraPreset: { id: CameraPresetId; nonce: number };
  toast: { message: string; id: number } | null;
  hydrated: boolean;
  lastBlobChange: { slot: SlotId; nonce: number } | null;

  projects: ProjectMeta[];
  activeProjectId: string;
  isSwitchingProject: boolean;
  folderSyncNeeded: boolean;
  isSyncingFolder: boolean;

  selectSlot: (slot: SlotId, pulse?: boolean) => void;
  setHoveredSlot: (slot: SlotId | null) => void;
  setSlotImage: (
    slot: SlotId,
    blob: Blob,
    options?: {
      silent?: boolean;
      skipAutoBleed?: boolean;
      sourceLabel?: string;
      preserveTransform?: boolean;
      fileName?: string | null;
      skipBlobEvent?: boolean;
    }
  ) => Promise<void>;
  hydrateSlotBlob: (slot: SlotId, blob: Blob, meta?: Partial<SlotData>) => void;
  clearSlot: (slot: SlotId) => void;
  toggleSlotVisibility: (slot: SlotId) => void;
  updateSlotTransform: (slot: SlotId, partial: Partial<SlotTransform>) => void;
  resetSlotTransform: (slot: SlotId) => void;
  setProjectsState: (activeProjectId: string, projects: ProjectMeta[]) => void;
  setIsSwitchingProject: (v: boolean) => void;
  setFolderSyncNeeded: (v: boolean) => void;
  setIsSyncingFolder: (v: boolean) => void;
  resetWorkspaceForProjectLoad: () => void;

  setLidOpen: (v: number) => void;
  toggleLidOpen: () => void;
  setDiscLift: (v: number) => void;
  setBookletSlide: (v: number) => void;
  setPaperStock: (p: PaperStock) => void;
  setDiscInk: (d: DiscInkMode) => void;
  setTrayColor: (t: TrayColor) => void;
  setObiVariant: (o: ObiVariant) => void;
  setRoomPreset: (r: RoomLightingPreset) => void;
  setLightBrightness: (v: number) => void;
  setLightAngle: (deg: number) => void;
  setAutoRotate: (v: boolean) => void;
  toggleAutoRotate: () => void;

  setExportScale: (s: 2 | 4) => void;
  setIsExporting: (v: boolean) => void;
  setUiVisible: (v: boolean) => void;
  toggleUiVisible: () => void;
  triggerCameraPreset: (id: CameraPresetId) => void;
  setToast: (message: string | null) => void;
  setHydrated: (v: boolean) => void;
  applyPersistedSettings: (settings: Partial<PersistedSettings>) => void;
}

const DEFAULT_TRANSFORM: SlotTransform = {
  fit: 'cover',
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  trimBleed: false,
};

function makeInitialSlots(): Record<SlotId, SlotData> {
  const rec = {} as Record<SlotId, SlotData>;
  for (const s of CD_SLOTS) {
    rec[s.id] = {
      ...DEFAULT_TRANSFORM,
      blob: null,
      previewUrl: null,
      naturalWidth: 0,
      naturalHeight: 0,
      autoBleedDetected: false,
      visible: true,
      fileName: null,
      revision: 0,
    };
  }
  return rec;
}

async function decodeImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  try {
    const bmp = await createImageBitmap(blob);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  } catch {
    return { width: 0, height: 0 };
  }
}

let toastTimer: number | null = null;
let blobNonce = 0;
let presetNonce = 0;

export const useMockupStore = create<MockupState>((set, get) => ({
  activeSlot: 'front_cover',
  hoveredSlot: null,
  selectionPulse: null,
  slots: makeInitialSlots(),

  lidOpen: 0,
  discLift: 0,
  bookletSlide: 0,
  paperStock: 'silk',
  discInk: 'white',
  trayColor: 'clear',
  obiVariant: '15_105_30',
  roomPreset: 'studio',
  lightBrightness: 1.25,
  lightAngle: 0,
  autoRotate: false,

  exportScale: 2,
  isExporting: false,
  uiVisible: false,
  cameraPreset: { id: 2, nonce: 0 },
  toast: null,
  hydrated: false,
  lastBlobChange: null,

  projects: [],
  activeProjectId: 'proj-default',
  isSwitchingProject: false,
  folderSyncNeeded: false,
  isSyncingFolder: false,

  selectSlot: (slot, pulse = true) => {
    set({
      activeSlot: slot,
      selectionPulse: pulse ? { slot, at: performance.now() } : get().selectionPulse,
    });
  },

  setHoveredSlot: (slot) => set({ hoveredSlot: slot }),

  setSlotImage: async (slot, blob, options = {}) => {
    const dims = await decodeImageDimensions(blob);
    if (dims.width === 0 || dims.height === 0) {
      get().setToast('Unsupported image');
      return;
    }

    const state = get();
    const prev = state.slots[slot];
    if (prev.previewUrl) {
      URL.revokeObjectURL(prev.previewUrl);
    }

    const previewUrl = URL.createObjectURL(blob);
    const { detected, matchedObiVariant } = options.skipAutoBleed
      ? { detected: prev.autoBleedDetected, matchedObiVariant: null }
      : detectShinSekaiBleed(slot, dims.width, dims.height, state.obiVariant);

    const nextObi =
      slot === 'obi_strip' && matchedObiVariant ? matchedObiVariant : state.obiVariant;
    const nextTrim = options.preserveTransform ? prev.trimBleed : detected;

    const nextSlotData: SlotData = {
      ...prev,
      ...(options.preserveTransform ? {} : DEFAULT_TRANSFORM),
      blob,
      previewUrl,
      naturalWidth: dims.width,
      naturalHeight: dims.height,
      trimBleed: nextTrim,
      autoBleedDetected: detected,
      visible: true,
      fileName: options.fileName !== undefined ? options.fileName : (blob instanceof File ? blob.name : prev.fileName),
      revision: prev.revision + 1,
    };

    if (!options.skipBlobEvent) {
      blobNonce += 1;
    }
    set((s) => ({
      activeSlot: options.skipBlobEvent ? s.activeSlot : slot,
      obiVariant: nextObi,
      selectionPulse: options.skipBlobEvent ? s.selectionPulse : { slot, at: performance.now() },
      lastBlobChange: options.skipBlobEvent ? s.lastBlobChange : { slot, nonce: blobNonce },
      slots: {
        ...s.slots,
        [slot]: nextSlotData,
      },
    }));

    if (!options.silent) {
      const slotLabel = CD_SLOTS.find((s) => s.id === slot)?.label ?? slot;
      const suffix =
        slot === 'obi_strip' && matchedObiVariant
          ? ` · ${matchedObiVariant.replace('_105_', '/')}${detected ? ' · Bleed trimmed' : ''}`
          : detected
            ? ' · 3mm bleed trimmed'
            : '';
      get().setToast(`${options.sourceLabel ?? 'Mapped'} ${slotLabel}${suffix}`);
    }
  },

  hydrateSlotBlob: (slot, blob, meta) => {
    const prev = get().slots[slot];
    if (prev.previewUrl) URL.revokeObjectURL(prev.previewUrl);
    const previewUrl = URL.createObjectURL(blob);
    set((s) => ({
      slots: {
        ...s.slots,
        [slot]: {
          ...prev,
          ...meta,
          blob,
          previewUrl,
          revision: prev.revision + 1,
        },
      },
    }));
  },

  clearSlot: (slot) => {
    const prev = get().slots[slot];
    if (prev.previewUrl) {
      URL.revokeObjectURL(prev.previewUrl);
    }
    blobNonce += 1;
    set((s) => ({
      lastBlobChange: { slot, nonce: blobNonce },
      slots: {
        ...s.slots,
        [slot]: {
          ...DEFAULT_TRANSFORM,
          blob: null,
          previewUrl: null,
          naturalWidth: 0,
          naturalHeight: 0,
          autoBleedDetected: false,
          visible: true,
          fileName: null,
          revision: prev.revision + 1,
        },
      },
    }));
  },

  toggleSlotVisibility: (slot) => {
    set((s) => {
      const cur = s.slots[slot];
      return {
        slots: {
          ...s.slots,
          [slot]: {
            ...cur,
            visible: !cur.visible,
            revision: cur.revision + 1,
          },
        },
      };
    });
  },

  updateSlotTransform: (slot, partial) => {
    set((s) => ({
      slots: {
        ...s.slots,
        [slot]: {
          ...s.slots[slot],
          ...partial,
          revision: s.slots[slot].revision + 1,
        },
      },
    }));
  },

  resetSlotTransform: (slot) => {
    set((s) => {
      const cur = s.slots[slot];
      return {
        slots: {
          ...s.slots,
          [slot]: {
            ...cur,
            ...DEFAULT_TRANSFORM,
            trimBleed: cur.autoBleedDetected,
            revision: cur.revision + 1,
          },
        },
      };
    });
  },

  setLidOpen: (v) => set({ lidOpen: Math.max(0, Math.min(1, v)) }),
  toggleLidOpen: () => set((s) => ({ lidOpen: s.lidOpen > 0.5 ? 0 : 1 })),
  setDiscLift: (v) => set({ discLift: Math.max(0, Math.min(1, v)) }),
  setBookletSlide: (v) => set({ bookletSlide: Math.max(0, Math.min(1, v)) }),
  setPaperStock: (paperStock) => set({ paperStock }),
  setDiscInk: (discInk) => set({ discInk }),
  setTrayColor: (trayColor) => set({ trayColor }),
  setRoomPreset: (roomPreset) => set({ roomPreset }),
  setLightBrightness: (v) => set({ lightBrightness: Math.max(0.5, Math.min(2.0, v)) }),
  setLightAngle: (deg) => set({ lightAngle: ((deg % 360) + 360) % 360 }),
  setAutoRotate: (autoRotate) => set({ autoRotate }),
  toggleAutoRotate: () => set((s) => ({ autoRotate: !s.autoRotate })),
  setObiVariant: (obiVariant) =>
    set((s) => ({
      obiVariant,
      slots: {
        ...s.slots,
        obi_strip: {
          ...s.slots.obi_strip,
          revision: s.slots.obi_strip.revision + 1,
        },
      },
    })),

  setExportScale: (exportScale) => set({ exportScale }),
  setIsExporting: (isExporting) => set({ isExporting }),
  setUiVisible: (uiVisible) => set({ uiVisible }),
  toggleUiVisible: () => set((s) => ({ uiVisible: !s.uiVisible })),

  triggerCameraPreset: (id) => {
    presetNonce += 1;
    set({ cameraPreset: { id, nonce: presetNonce } });
  },

  setToast: (message) => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (!message) {
      set({ toast: null });
      return;
    }
    const id = Date.now();
    set({ toast: { message, id } });
    toastTimer = window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
      toastTimer = null;
    }, 1500);
  },

  setHydrated: (hydrated) => set({ hydrated }),

  setProjectsState: (activeProjectId, projects) => set({ activeProjectId, projects }),
  setIsSwitchingProject: (isSwitchingProject) => set({ isSwitchingProject }),
  setFolderSyncNeeded: (folderSyncNeeded) => set({ folderSyncNeeded }),
  setIsSyncingFolder: (isSyncingFolder) => set({ isSyncingFolder }),

  resetWorkspaceForProjectLoad: () => {
    const curSlots = get().slots;
    const nextSlots = makeInitialSlots();
    for (const s of CD_SLOTS) {
      const prev = curSlots[s.id];
      if (prev.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      // Increment revision above previous so JewelCase textures clear cleanly
      nextSlots[s.id].revision = prev.revision + 1;
    }
    set({
      activeSlot: 'front_cover',
      hoveredSlot: null,
      selectionPulse: null,
      slots: nextSlots,
      lidOpen: 0,
      discLift: 0,
      bookletSlide: 0,
      paperStock: 'silk',
      discInk: 'white',
      trayColor: 'clear',
      obiVariant: '15_105_30',
      roomPreset: 'studio',
      lightBrightness: 1.25,
      lightAngle: 0,
      autoRotate: false,
      exportScale: 2,
      folderSyncNeeded: false,
    });
  },

  applyPersistedSettings: (settings) => {
    set((s) => {
      const nextSlots = { ...s.slots };
      if (settings.transforms) {
        for (const spec of CD_SLOTS) {
          const t = settings.transforms[spec.id];
          if (t) {
            nextSlots[spec.id] = {
              ...nextSlots[spec.id],
              fit: t.fit ?? 'cover',
              scale: t.scale ?? 1,
              offsetX: t.offsetX ?? 0,
              offsetY: t.offsetY ?? 0,
              trimBleed: t.trimBleed ?? false,
              autoBleedDetected: t.autoBleedDetected ?? false,
              naturalWidth: t.naturalWidth ?? 0,
              naturalHeight: t.naturalHeight ?? 0,
              visible: t.visible ?? true,
              fileName: t.fileName ?? null,
            };
          }
        }
      }
      return {
        lidOpen: settings.lidOpen ?? s.lidOpen,
        discLift: settings.discLift ?? s.discLift,
        bookletSlide: settings.bookletSlide ?? s.bookletSlide,
        paperStock: settings.paperStock ?? s.paperStock,
        discInk: settings.discInk ?? s.discInk,
        trayColor: settings.trayColor ?? s.trayColor,
        obiVariant: settings.obiVariant ?? s.obiVariant,
        roomPreset: settings.roomPreset ?? s.roomPreset,
        lightBrightness: settings.lightBrightness ?? s.lightBrightness,
        lightAngle: settings.lightAngle ?? s.lightAngle,
        autoRotate: settings.autoRotate ?? s.autoRotate,
        exportScale: settings.exportScale ?? s.exportScale,
        activeSlot: settings.activeSlot ?? s.activeSlot,
        slots: nextSlots,
      };
    });
  },
}));

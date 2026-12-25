export type SlotId =
  | 'front_cover'
  | 'front_inside'
  | 'booklet_inner'
  | 'back_inlay'
  | 'tray_insert'
  | 'cd_disc'
  | 'obi_strip';

export type ObiVariant = 'off' | '15_105_15' | '15_105_30' | '30_105_30';
export type ActiveObiVariant = Exclude<ObiVariant, 'off'>;
export type PaperStock = 'silk' | 'gloss' | 'matte';
export type DiscInkMode = 'white' | 'metallic';
export type TrayColor = 'clear' | 'black' | 'white';
export type FitMode = 'cover' | 'contain' | 'stretch';
export type ModelId = 'cd_jewel_case';

export interface ObiSpec {
  id: ActiveObiVariant;
  label: string;
  meshName: string;
  innerMeshName: string;
  backMm: number;
  spineMm: number;
  frontMm: number;
  trimMm: [number, number];
  bleedMm: number;
  psdPx: [number, number];
  psdName: string;
}

export interface SlotSpec {
  id: SlotId;
  label: string;
  trimMm: [number, number];
  bleedMm: number;
  psdPx: [number, number];
  psdName: string;
  isDisc?: boolean;
  isObi?: boolean;
  meshNames: string[];
  aspect: number;
}

export interface ModelConfig {
  id: ModelId;
  label: string;
  glbPath: string;
  slots: SlotSpec[];
}

export const OBI_VARIANTS: Record<ActiveObiVariant, ObiSpec> = {
  '15_105_15': {
    id: '15_105_15',
    label: '15/15',
    meshName: 'obi_15_105_15',
    innerMeshName: 'obi_15_105_15_inner',
    backMm: 15,
    spineMm: 10.5,
    frontMm: 15,
    trimMm: [40.5, 120],
    bleedMm: 3,
    psdPx: [641, 1736],
    psdName: 'cap_15_10.5_15.psd',
  },
  '15_105_30': {
    id: '15_105_30',
    label: '15/30',
    meshName: 'obi_15_105_30',
    innerMeshName: 'obi_15_105_30_inner',
    backMm: 15,
    spineMm: 10.5,
    frontMm: 30,
    trimMm: [55.5, 120],
    bleedMm: 3,
    psdPx: [847, 1736],
    psdName: 'cap_15mm(outside).psd',
  },
  '30_105_30': {
    id: '30_105_30',
    label: '30/30',
    meshName: 'obi_30_105_30',
    innerMeshName: 'obi_30_105_30_inner',
    backMm: 30,
    spineMm: 10.5,
    frontMm: 30,
    trimMm: [70.5, 120],
    bleedMm: 3,
    psdPx: [1054, 1736],
    psdName: 'cap_30mm.psd',
  },
};

export const OBI_ORDER: ObiVariant[] = ['off', '15_105_15', '15_105_30', '30_105_30'];

/**
 * Exact print frame specs derived from Shin Sekai - PSD pixel-fit frames.pdf (350 ppi, 3 mm bleed).
 * Structured cleanly as a data-driven model registry so V2 Vinyl Jacket slots can reuse the pipeline.
 */
export const CD_SLOTS: SlotSpec[] = [
  {
    id: 'front_cover',
    label: 'Front',
    trimMm: [121, 119.5],
    bleedMm: 3,
    psdPx: [1750, 1729],
    psdName: 'jacket_2P(1P,outside).psd',
    meshNames: ['front_cover'],
    aspect: 121 / 119.5,
  },
  {
    id: 'front_inside',
    label: 'Inside',
    trimMm: [121, 119.5],
    bleedMm: 3,
    psdPx: [1750, 1729],
    psdName: 'jacket_2P(2P,inside).psd',
    meshNames: ['front_inside'],
    aspect: 121 / 119.5,
  },
  {
    id: 'booklet_inner',
    label: 'Booklet',
    trimMm: [242, 119.5],
    bleedMm: 3,
    psdPx: [3417, 1729],
    psdName: 'jacket_2P3P(inside).psd',
    meshNames: ['booklet_inner_left', 'booklet_inner_right'],
    aspect: 242 / 119.5,
  },
  {
    id: 'back_inlay',
    label: 'Back',
    trimMm: [150, 117.5],
    bleedMm: 3,
    psdPx: [2150, 1702],
    psdName: 'backoutside.psd',
    meshNames: ['back_inlay'],
    aspect: 150 / 117.5,
  },
  {
    id: 'tray_insert',
    label: 'Tray',
    trimMm: [150, 117.5],
    bleedMm: 3,
    psdPx: [2150, 1702],
    psdName: 'backinside.psd',
    meshNames: ['tray_insert'],
    aspect: 150 / 117.5,
  },
  {
    id: 'cd_disc',
    label: 'Disc',
    trimMm: [120, 120],
    bleedMm: 0,
    psdPx: [1654, 1654],
    psdName: '04 Disc Face.svg',
    isDisc: true,
    meshNames: ['cd_disc_label'],
    aspect: 1,
  },
  {
    id: 'obi_strip',
    label: 'Obi',
    trimMm: [55.5, 120],
    bleedMm: 3,
    psdPx: [847, 1736],
    psdName: 'cap_15mm(outside).psd',
    isObi: true,
    meshNames: ['obi_15_105_15', 'obi_15_105_30', 'obi_30_105_30'],
    aspect: 55.5 / 120,
  },
];

export const SLOT_MAP: Record<SlotId, SlotSpec> = Object.fromEntries(
  CD_SLOTS.map((s) => [s.id, s])
) as Record<SlotId, SlotSpec>;

export const MODEL_REGISTRY: Record<ModelId, ModelConfig> = {
  cd_jewel_case: {
    id: 'cd_jewel_case',
    label: 'CD Jewel Case',
    glbPath: '/models/jewel-case.glb',
    slots: CD_SLOTS,
  },
};

export function getEffectiveSlotDims(slotId: SlotId, obiVariant: ObiVariant): {
  trimMm: [number, number];
  bleedMm: number;
  psdPx: [number, number];
  aspect: number;
} {
  if (slotId === 'obi_strip') {
    const key: ActiveObiVariant = obiVariant === 'off' ? '15_105_30' : obiVariant;
    const spec = OBI_VARIANTS[key];
    return {
      trimMm: spec.trimMm,
      bleedMm: spec.bleedMm,
      psdPx: spec.psdPx,
      aspect: spec.trimMm[0] / spec.trimMm[1],
    };
  }
  const slot = SLOT_MAP[slotId];
  return {
    trimMm: slot.trimMm,
    bleedMm: slot.bleedMm,
    psdPx: slot.psdPx,
    aspect: slot.aspect,
  };
}

export function detectObiVariant(width: number, height: number): ActiveObiVariant | null {
  if (width < 250 || height < 400) return null;
  const imgAspect = width / height;
  let best: ActiveObiVariant | null = null;
  let bestErr = Infinity;
  for (const key of Object.keys(OBI_VARIANTS) as ActiveObiVariant[]) {
    const spec = OBI_VARIANTS[key];
    const [pw, ph] = spec.psdPx;
    const exactMatch = Math.abs(width - pw) <= 8 && Math.abs(height - ph) <= 8;
    if (exactMatch) return key;
    const bleedAspect = pw / ph;
    const trimAspect = spec.trimMm[0] / spec.trimMm[1];
    const err = Math.min(
      Math.abs(imgAspect - bleedAspect) / bleedAspect,
      Math.abs(imgAspect - trimAspect) / trimAspect
    );
    if (err < 0.05 && err < bestErr) {
      bestErr = err;
      best = key;
    }
  }
  return best;
}

export function detectShinSekaiBleed(
  slotId: SlotId,
  width: number,
  height: number,
  obiVariant: ObiVariant
): { detected: boolean; matchedObiVariant: ActiveObiVariant | null } {
  const slot = SLOT_MAP[slotId];
  if (slot.bleedMm <= 0) {
    return { detected: false, matchedObiVariant: null };
  }

  if (slotId === 'obi_strip') {
    const matched = detectObiVariant(width, height);
    const key: ActiveObiVariant = matched ?? (obiVariant === 'off' ? '15_105_30' : obiVariant);
    const spec = OBI_VARIANTS[key];
    const [pw, ph] = spec.psdPx;
    const exact = Math.abs(width - pw) <= 6 && Math.abs(height - ph) <= 6;
    const ratio = width / height;
    const bleedRatio = pw / ph;
    const ratioMatch = width >= 500 && Math.abs(ratio - bleedRatio) / bleedRatio <= 0.015;
    return { detected: exact || ratioMatch, matchedObiVariant: matched };
  }

  const [pw, ph] = slot.psdPx;
  const exact = Math.abs(width - pw) <= 6 && Math.abs(height - ph) <= 6;
  const ratio = width / height;
  const bleedRatio = pw / ph;
  const ratioMatch = width > 500 && height > 500 && Math.abs(ratio - bleedRatio) / bleedRatio <= 0.012;
  return { detected: exact || ratioMatch, matchedObiVariant: null };
}

export function formatTrimSpec(slotId: SlotId, obiVariant: ObiVariant): string {
  const { trimMm } = getEffectiveSlotDims(slotId, obiVariant);
  if (slotId === 'cd_disc') return `Ø${trimMm[0]} mm`;
  return `${trimMm[0]}×${trimMm[1]} mm`;
}

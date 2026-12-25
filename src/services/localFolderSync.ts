import { CD_SLOTS, type SlotId } from '../config/slots';
import {
  loadProjectDirHandle,
  loadSlotFileHandle,
  saveProjectBlob,
} from './projectStorage';
import { useMockupStore } from '../store/useMockupStore';

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|avif|bmp)$/i;

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showDirectoryPicker === 'function'
  );
}

export function isOpenFilePickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showOpenFilePicker === 'function'
  );
}

export function isImageFilename(filename: string): boolean {
  return IMAGE_EXT_RE.test(filename.trim());
}

/**
 * Matches a local artwork filename onto one of the 7 CD print slots.
 * Checks explicit per-slot saved filename mappings first, then Shin Sekai PSD names,
 * then clean generic keywords.
 */
export function matchFilenameToSlot(
  filename: string,
  explicitMap?: Partial<Record<SlotId, string>>
): SlotId | null {
  if (!isImageFilename(filename)) return null;
  const lower = filename.trim().toLowerCase();
  const base = lower.replace(IMAGE_EXT_RE, '');

  // 1. Explicit previously mapped filenames (highest priority)
  if (explicitMap) {
    for (const slot of CD_SLOTS) {
      const target = explicitMap[slot.id]?.trim().toLowerCase();
      if (target && target === lower) {
        return slot.id;
      }
    }
  }

  // 2. Exact Shin Sekai PSD export naming conventions
  if (base.includes('jacket_2p(1p') || base.includes('1p,outside') || base.includes('4p1p')) {
    return 'front_cover';
  }
  if (base.includes('jacket_2p(2p') || base.includes('2p,inside')) {
    return 'front_inside';
  }
  if (
    base.includes('2p3p') ||
    base.includes('jacket_6p_inside') ||
    base.includes('6p_inside') ||
    base.includes('booklet')
  ) {
    return 'booklet_inner';
  }
  if (base.includes('backoutside') || base.includes('back_outside')) {
    return 'back_inlay';
  }
  if (base.includes('backinside') || base.includes('back_inside')) {
    return 'tray_insert';
  }
  if (base.includes('04 disc') || base.includes('disc face') || base.includes('discface')) {
    return 'cd_disc';
  }
  if (base.includes('cap_15') || base.includes('cap_30') || base.includes('obi')) {
    return 'obi_strip';
  }

  // Numbered frame prefixes from Shin Sekai PDF (01..05)
  if (/^0?1[\s_-]/.test(base)) return 'front_cover';
  if (/^0?2[\s_-]/.test(base)) return 'front_inside';
  if (/^0?3[\s_-]/.test(base)) return 'back_inlay';
  if (/^0?4[\s_-]/.test(base)) return 'tray_insert';
  if (/^0?5[\s_-]/.test(base)) return 'cd_disc';

  // 3. Clean generic keywords (order avoids collisions like "front_inside" matching "front")
  if (base.includes('inside') || base.includes('secondary') || base.includes('lid')) {
    return 'front_inside';
  }
  if (base.includes('tray') || base.includes('under-disc') || base.includes('underdisc') || base.includes('under')) {
    return 'tray_insert';
  }
  if (base.includes('spread') || base.includes('foldout') || base.includes('inner')) {
    return 'booklet_inner';
  }
  if (base.includes('front') || base.includes('cover')) {
    return 'front_cover';
  }
  if (base.includes('back') || base.includes('rear') || base.includes('tracklist') || base.includes('track_list')) {
    return 'back_inlay';
  }
  if (base.includes('disc') || base.includes('cd') || base.includes('label')) {
    return 'cd_disc';
  }

  return null;
}

export interface MatchedDiskFile {
  slotId: SlotId;
  file: File;
  fileName: string;
}

export async function scanDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  explicitMap?: Partial<Record<SlotId, string>>
): Promise<MatchedDiskFile[]> {
  const matched = new Map<SlotId, MatchedDiskFile>();
  const seenExplicit = new Set<SlotId>();

  for await (const entry of dirHandle.values()) {
    if (entry.kind !== 'file') continue;
    if (!isImageFilename(entry.name)) continue;

    const slotId = matchFilenameToSlot(entry.name, explicitMap);
    if (!slotId) continue;

    const isExplicit =
      explicitMap?.[slotId]?.trim().toLowerCase() === entry.name.trim().toLowerCase();
    if (seenExplicit.has(slotId) && !isExplicit) continue;
    if (matched.has(slotId) && !isExplicit) continue;

    const fileHandle = entry as FileSystemFileHandle;
    const file = await fileHandle.getFile();
    if (file.size === 0) continue;
    matched.set(slotId, { slotId, file, fileName: entry.name });
    if (isExplicit) seenExplicit.add(slotId);
  }

  return Array.from(matched.values());
}

export function matchFileListToSlots(
  files: FileList | File[],
  explicitMap?: Partial<Record<SlotId, string>>
): MatchedDiskFile[] {
  const matched = new Map<SlotId, MatchedDiskFile>();
  const seenExplicit = new Set<SlotId>();

  for (const file of Array.from(files)) {
    if (!isImageFilename(file.name) && !file.type.startsWith('image/')) continue;
    const slotId = matchFilenameToSlot(file.name, explicitMap);
    if (!slotId) continue;

    const isExplicit =
      explicitMap?.[slotId]?.trim().toLowerCase() === file.name.trim().toLowerCase();
    if (seenExplicit.has(slotId) && !isExplicit) continue;
    if (matched.has(slotId) && !isExplicit) continue;

    matched.set(slotId, { slotId, file, fileName: file.name });
    if (isExplicit) seenExplicit.add(slotId);
  }

  return Array.from(matched.values());
}

async function ensureReadPermission(
  handle: FileSystemHandle,
  interactive: boolean
): Promise<'granted' | 'prompt' | 'denied'> {
  if (typeof handle.queryPermission !== 'function') return 'granted';
  try {
    const cur = await handle.queryPermission({ mode: 'read' });
    if (cur === 'granted') return 'granted';
    if (!interactive || typeof handle.requestPermission !== 'function') return cur;
    return await handle.requestPermission({ mode: 'read' });
  } catch {
    return 'denied';
  }
}

export interface DiskSyncResult {
  status: 'synced' | 'needs_permission' | 'no_link' | 'error';
  updatedCount: number;
  folderName: string | null;
}

export async function syncProjectFromDisk(
  projectId: string,
  options: { interactive: boolean }
): Promise<DiskSyncResult> {
  const store = useMockupStore.getState();
  const explicitMap: Partial<Record<SlotId, string>> = {};
  for (const s of CD_SLOTS) {
    const fn = store.slots[s.id].fileName;
    if (fn) explicitMap[s.id] = fn;
  }

  const dirHandle = await loadProjectDirHandle(projectId);
  const fileHandles: Partial<Record<SlotId, FileSystemFileHandle>> = {};
  let hasAnyFileHandle = false;
  await Promise.all(
    CD_SLOTS.map(async (s) => {
      const fh = await loadSlotFileHandle(projectId, s.id);
      if (fh) {
        fileHandles[s.id] = fh;
        hasAnyFileHandle = true;
      }
    })
  );

  if (!dirHandle && !hasAnyFileHandle) {
    return { status: 'no_link', updatedCount: 0, folderName: null };
  }

  let needsPermission = false;
  let updatedCount = 0;

  try {
    // 1. Sync linked project folder first
    if (dirHandle) {
      const perm = await ensureReadPermission(dirHandle, options.interactive);
      if (perm !== 'granted') {
        needsPermission = true;
      } else {
        const items = await scanDirectoryHandle(dirHandle, explicitMap);
        for (const item of items) {
          const hadExisting = Boolean(useMockupStore.getState().slots[item.slotId].blob);
          await useMockupStore.getState().setSlotImage(item.slotId, item.file, {
            silent: true,
            preserveTransform: hadExisting,
            fileName: item.fileName,
            skipBlobEvent: true,
          });
          await saveProjectBlob(projectId, item.slotId, item.file);
          updatedCount += 1;
        }
      }
    }

    // 2. Sync any individually linked per-slot file handles
    for (const slot of CD_SLOTS) {
      const fh = fileHandles[slot.id];
      if (!fh) continue;
      const perm = await ensureReadPermission(fh, options.interactive);
      if (perm !== 'granted') {
        needsPermission = true;
        continue;
      }
      try {
        const file = await fh.getFile();
        if (file.size === 0) continue;
        const hadExisting = Boolean(useMockupStore.getState().slots[slot.id].blob);
        await useMockupStore.getState().setSlotImage(slot.id, file, {
          silent: true,
          preserveTransform: hadExisting,
          fileName: file.name,
          skipBlobEvent: true,
        });
        await saveProjectBlob(projectId, slot.id, file);
        updatedCount += 1;
      } catch {
        // File may have been moved/renamed; keep cached IndexedDB blob untouched
      }
    }
  } catch {
    return { status: 'error', updatedCount, folderName: dirHandle?.name ?? null };
  }

  if (needsPermission && updatedCount === 0) {
    return { status: 'needs_permission', updatedCount: 0, folderName: dirHandle?.name ?? null };
  }
  return {
    status: needsPermission ? 'needs_permission' : 'synced',
    updatedCount,
    folderName: dirHandle?.name ?? null,
  };
}

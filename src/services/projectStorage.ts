import { del, get, set } from 'idb-keyval';
import { CD_SLOTS, type SlotId } from '../config/slots';
import type { PersistedSettings } from '../store/useMockupStore';

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
  linkedFolderName: string | null;
}

export interface ProjectRegistry {
  activeProjectId: string;
  projects: ProjectMeta[];
  demoSeeded?: boolean;
}

const REGISTRY_KEY = 'cd-mockup:v2:registry';
const LEGACY_SETTINGS_KEY = 'cd-mockup:v1:settings';
const LEGACY_BLOB_PREFIX = 'cd-mockup:v1:blob:';

const projKey = (id: string, suffix: string) => `cd-mockup:v2:proj:${id}:${suffix}`;

export function settingsKey(projectId: string) {
  return projKey(projectId, 'settings');
}

export function blobKey(projectId: string, slotId: SlotId) {
  return projKey(projectId, `blob:${slotId}`);
}

export function dirHandleKey(projectId: string) {
  return projKey(projectId, 'dirHandle');
}

export function fileHandleKey(projectId: string, slotId: SlotId) {
  return projKey(projectId, `fileHandle:${slotId}`);
}

export async function saveRegistry(registry: ProjectRegistry): Promise<void> {
  await set(REGISTRY_KEY, registry);
}

export async function loadOrMigrateRegistry(): Promise<{
  registry: ProjectRegistry;
  isFirstLaunch: boolean;
}> {
  const existing = await get<ProjectRegistry>(REGISTRY_KEY);
  if (existing && Array.isArray(existing.projects) && existing.projects.length > 0) {
    const activeExists = existing.projects.some((p) => p.id === existing.activeProjectId);
    if (!activeExists) {
      const fixed: ProjectRegistry = {
        ...existing,
        activeProjectId: existing.projects[0].id,
      };
      await saveRegistry(fixed);
      return { registry: fixed, isFirstLaunch: false };
    }
    return { registry: existing, isFirstLaunch: false };
  }

  // Migrate any legacy v1 single-project IndexedDB state seamlessly into the first project
  const defaultId = 'proj-default';
  const legacySettings = await get<PersistedSettings>(LEGACY_SETTINGS_KEY);
  if (legacySettings) {
    await set(settingsKey(defaultId), legacySettings);
  }
  let anyLegacyBlobFound = false;
  await Promise.all(
    CD_SLOTS.map(async (spec) => {
      const legacyBlob = await get<Blob>(`${LEGACY_BLOB_PREFIX}${spec.id}`);
      if (legacyBlob instanceof Blob && legacyBlob.size > 0) {
        anyLegacyBlobFound = true;
        await set(blobKey(defaultId, spec.id), legacyBlob);
      }
    })
  );

  const hadLegacyData = Boolean(legacySettings || anyLegacyBlobFound);
  const registry: ProjectRegistry = {
    activeProjectId: defaultId,
    demoSeeded: hadLegacyData,
    projects: [
      {
        id: defaultId,
        name: hadLegacyData ? 'Untitled CD' : 'Reference Guide',
        updatedAt: Date.now(),
        linkedFolderName: null,
      },
    ],
  };
  await saveRegistry(registry);
  return { registry, isFirstLaunch: !hadLegacyData };
}

export async function hasAnyProjectBlobs(projectId: string): Promise<boolean> {
  const results = await Promise.all(CD_SLOTS.map((spec) => loadProjectBlob(projectId, spec.id)));
  return results.some(Boolean);
}

export async function loadProjectSettings(projectId: string): Promise<PersistedSettings | undefined> {
  return get<PersistedSettings>(settingsKey(projectId));
}

export async function saveProjectSettings(
  projectId: string,
  settings: PersistedSettings
): Promise<void> {
  await set(settingsKey(projectId), settings);
}

export async function loadProjectBlob(projectId: string, slotId: SlotId): Promise<Blob | undefined> {
  const val = await get<Blob>(blobKey(projectId, slotId));
  return val instanceof Blob && val.size > 0 ? val : undefined;
}

export async function saveProjectBlob(
  projectId: string,
  slotId: SlotId,
  blob: Blob | null
): Promise<void> {
  const key = blobKey(projectId, slotId);
  if (blob) {
    await set(key, blob);
  } else {
    await del(key);
  }
}

export async function loadProjectDirHandle(
  projectId: string
): Promise<FileSystemDirectoryHandle | null> {
  try {
    const val = await get<FileSystemDirectoryHandle>(dirHandleKey(projectId));
    return val ?? null;
  } catch {
    return null;
  }
}

export async function saveProjectDirHandle(
  projectId: string,
  handle: FileSystemDirectoryHandle | null
): Promise<void> {
  const key = dirHandleKey(projectId);
  try {
    if (handle) {
      await set(key, handle);
    } else {
      await del(key);
    }
  } catch {
    // Graceful fallback if browser restricts cloning FileSystemHandle into IndexedDB
  }
}

export async function loadSlotFileHandle(
  projectId: string,
  slotId: SlotId
): Promise<FileSystemFileHandle | null> {
  try {
    const val = await get<FileSystemFileHandle>(fileHandleKey(projectId, slotId));
    return val ?? null;
  } catch {
    return null;
  }
}

export async function saveSlotFileHandle(
  projectId: string,
  slotId: SlotId,
  handle: FileSystemFileHandle | null
): Promise<void> {
  const key = fileHandleKey(projectId, slotId);
  try {
    if (handle) {
      await set(key, handle);
    } else {
      await del(key);
    }
  } catch {
    // Graceful fallback
  }
}

export async function deleteProjectData(projectId: string): Promise<void> {
  await Promise.all([
    del(settingsKey(projectId)),
    del(dirHandleKey(projectId)),
    ...CD_SLOTS.map((s) => del(blobKey(projectId, s.id))),
    ...CD_SLOTS.map((s) => del(fileHandleKey(projectId, s.id))),
  ]);
}

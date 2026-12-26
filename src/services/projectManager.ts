import { CD_SLOTS, detectShinSekaiBleed, type SlotId } from '../config/slots';
import {
  isFileSystemAccessSupported,
  isOpenFilePickerSupported,
  matchFileListToSlots,
  syncProjectFromDisk,
} from './localFolderSync';
import {
  deleteProjectData,
  hasAnyProjectBlobs,
  loadOrMigrateRegistry,
  loadProjectBlob,
  loadProjectSettings,
  saveProjectBlob,
  saveProjectDirHandle,
  saveProjectSettings,
  saveRegistry,
  saveSlotFileHandle,
  type ProjectMeta,
  type ProjectRegistry,
} from './projectStorage';
import {
  REFERENCE_GUIDE_SETTINGS,
  generateReferenceGuideSlots,
} from './referenceMockup';
import { useMockupStore, type PersistedSettings } from '../store/useMockupStore';

let switchToken = 0;
let initRegistryPromise: Promise<ProjectRegistry> | null = null;

export function buildSettingsSnapshot(): PersistedSettings {
  const s = useMockupStore.getState();
  const transforms = {} as PersistedSettings['transforms'];
  for (const spec of CD_SLOTS) {
    const d = s.slots[spec.id];
    transforms[spec.id as SlotId] = {
      fit: d.fit,
      scale: d.scale,
      offsetX: d.offsetX,
      offsetY: d.offsetY,
      trimBleed: d.trimBleed,
      autoBleedDetected: d.autoBleedDetected,
      naturalWidth: d.naturalWidth,
      naturalHeight: d.naturalHeight,
      visible: d.visible,
      fileName: d.fileName,
    };
  }
  return {
    lidOpen: s.lidOpen,
    discLift: s.discLift,
    bookletSlide: s.bookletSlide,
    paperStock: s.paperStock,
    discInk: s.discInk,
    trayColor: s.trayColor,
    obiVariant: s.obiVariant,
    roomPreset: s.roomPreset,
    lightBrightness: s.lightBrightness,
    lightAngle: s.lightAngle,
    autoRotate: s.autoRotate,
    exportScale: s.exportScale,
    activeSlot: s.activeSlot,
    transforms,
  };
}

export async function flushCurrentProjectSettings(): Promise<void> {
  const { activeProjectId, hydrated, isSwitchingProject } = useMockupStore.getState();
  if (!hydrated || isSwitchingProject || !activeProjectId) return;
  try {
    await saveProjectSettings(activeProjectId, buildSettingsSnapshot());
  } catch {
    // ignore storage errors
  }
}

export async function loadProjectIntoStore(projectId: string): Promise<void> {
  const token = ++switchToken;
  const store = useMockupStore.getState();
  store.setIsSwitchingProject(true);
  store.resetWorkspaceForProjectLoad();

  try {
    const settings = await loadProjectSettings(projectId);
    if (token !== switchToken) return;
    if (settings) {
      useMockupStore.getState().applyPersistedSettings(settings);
    }

    await Promise.all(
      CD_SLOTS.map(async (spec) => {
        const blob = await loadProjectBlob(projectId, spec.id);
        if (token !== switchToken || !blob) return;
        const savedMeta = settings?.transforms?.[spec.id];
        useMockupStore.getState().hydrateSlotBlob(spec.id, blob, savedMeta);
      })
    );
    if (token !== switchToken) return;
  } finally {
    if (token === switchToken) {
      useMockupStore.getState().setIsSwitchingProject(false);
    }
  }

  // Non-interactive disk check: silently refresh if browser still holds read permission
  try {
    const res = await syncProjectFromDisk(projectId, { interactive: false });
    if (token !== switchToken) return;
    useMockupStore.getState().setFolderSyncNeeded(res.status === 'needs_permission');
  } catch {
    if (token === switchToken) {
      useMockupStore.getState().setFolderSyncNeeded(false);
    }
  }
}

function persistRegistryNow(activeProjectId: string, projects: ProjectMeta[]) {
  useMockupStore.getState().setProjectsState(activeProjectId, projects);
  void saveRegistry({ activeProjectId, projects, demoSeeded: true }).catch(() => {});
}

async function seedReferenceGuideIntoProject(projectId: string): Promise<void> {
  const generated = await generateReferenceGuideSlots();
  const transforms = {} as PersistedSettings['transforms'];

  for (const item of generated) {
    const { detected } = detectShinSekaiBleed(
      item.slotId,
      item.width,
      item.height,
      REFERENCE_GUIDE_SETTINGS.obiVariant
    );
    transforms[item.slotId] = {
      fit: 'cover',
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      trimBleed: detected,
      autoBleedDetected: detected,
      naturalWidth: item.width,
      naturalHeight: item.height,
      visible: true,
      fileName: item.fileName,
    };
  }

  const settings: PersistedSettings = {
    ...REFERENCE_GUIDE_SETTINGS,
    transforms,
  };

  await Promise.all([
    saveProjectSettings(projectId, settings),
    ...generated.map((item) => saveProjectBlob(projectId, item.slotId, item.blob)),
  ]);
}

function getNextReferenceGuideName(projects: ProjectMeta[]): string {
  const existing = new Set(projects.map((p) => p.name.toLowerCase()));
  if (!existing.has('reference guide')) return 'Reference Guide';
  let idx = 2;
  while (existing.has(`reference guide ${idx}`)) idx += 1;
  return `Reference Guide ${idx}`;
}

export async function initializeProjectsRegistry(): Promise<ProjectRegistry> {
  if (initRegistryPromise) return initRegistryPromise;

  initRegistryPromise = (async () => {
    const { registry, isFirstLaunch } = await loadOrMigrateRegistry();
    const shouldSeedEmptyDefault =
      !registry.demoSeeded &&
      registry.projects.length === 1 &&
      registry.projects[0].id === 'proj-default' &&
      !registry.projects[0].linkedFolderName &&
      !(await hasAnyProjectBlobs('proj-default'));

    if (isFirstLaunch || shouldSeedEmptyDefault) {
      await seedReferenceGuideIntoProject(registry.activeProjectId);
      const seededRegistry: ProjectRegistry = {
        ...registry,
        demoSeeded: true,
        projects: registry.projects.map((p) =>
          p.id === registry.activeProjectId
            ? { ...p, name: 'Reference Guide', updatedAt: Date.now() }
            : p
        ),
      };
      await saveRegistry(seededRegistry);
      return seededRegistry;
    }

    if (!registry.demoSeeded) {
      const updatedRegistry: ProjectRegistry = { ...registry, demoSeeded: true };
      await saveRegistry(updatedRegistry);
      return updatedRegistry;
    }

    return registry;
  })();

  try {
    return await initRegistryPromise;
  } catch (err) {
    initRegistryPromise = null;
    throw err;
  }
}

export async function createReferenceGuideProject(): Promise<string> {
  await flushCurrentProjectSettings();
  const s = useMockupStore.getState();
  const name = getNextReferenceGuideName(s.projects);
  const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const meta: ProjectMeta = {
    id,
    name,
    updatedAt: Date.now(),
    linkedFolderName: null,
  };
  await seedReferenceGuideIntoProject(id);
  const nextProjects = [...useMockupStore.getState().projects, meta];
  persistRegistryNow(id, nextProjects);
  await loadProjectIntoStore(id);
  useMockupStore.getState().setToast(`Loaded "${name}"`);
  return id;
}

export async function createProject(name?: string): Promise<string> {
  await flushCurrentProjectSettings();
  const s = useMockupStore.getState();
  const trimmed = name?.trim() || `Project ${s.projects.length + 1}`;
  const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const meta: ProjectMeta = {
    id,
    name: trimmed,
    updatedAt: Date.now(),
    linkedFolderName: null,
  };
  const nextProjects = [...s.projects, meta];
  persistRegistryNow(id, nextProjects);
  await loadProjectIntoStore(id);
  useMockupStore.getState().setToast(`Created "${trimmed}"`);
  return id;
}

export async function switchProject(projectId: string): Promise<void> {
  const s = useMockupStore.getState();
  if (projectId === s.activeProjectId) return;
  const target = s.projects.find((p) => p.id === projectId);
  if (!target) return;

  await flushCurrentProjectSettings();
  const nextProjects = s.projects.map((p) =>
    p.id === projectId ? { ...p, updatedAt: Date.now() } : p
  );
  persistRegistryNow(projectId, nextProjects);
  await loadProjectIntoStore(projectId);
  useMockupStore.getState().setToast(`Opened "${target.name}"`);
}

export async function renameProject(projectId: string, nextName: string): Promise<void> {
  const trimmed = nextName.trim();
  if (!trimmed) return;
  const s = useMockupStore.getState();
  const nextProjects = s.projects.map((p) =>
    p.id === projectId ? { ...p, name: trimmed, updatedAt: Date.now() } : p
  );
  persistRegistryNow(s.activeProjectId, nextProjects);
  useMockupStore.getState().setToast(`Renamed to "${trimmed}"`);
}

export async function deleteProject(projectId: string): Promise<void> {
  const s = useMockupStore.getState();
  if (s.projects.length <= 1) {
    s.setToast('Keep at least 1 project');
    return;
  }
  const removed = s.projects.find((p) => p.id === projectId);
  const nextProjects = s.projects.filter((p) => p.id !== projectId);
  const nextActive =
    s.activeProjectId === projectId ? nextProjects[0].id : s.activeProjectId;

  persistRegistryNow(nextActive, nextProjects);
  await deleteProjectData(projectId);
  if (s.activeProjectId === projectId) {
    await loadProjectIntoStore(nextActive);
  }
  useMockupStore.getState().setToast(`Deleted "${removed?.name ?? 'project'}"`);
}

export async function linkFolderToActiveProject(): Promise<'linked' | 'fallback' | 'cancelled'> {
  if (!isFileSystemAccessSupported()) {
    return 'fallback';
  }
  try {
    const dirHandle = await window.showDirectoryPicker!({ mode: 'read' });
    const s = useMockupStore.getState();
    const projectId = s.activeProjectId;
    await saveProjectDirHandle(projectId, dirHandle);

    const nextProjects = s.projects.map((p) =>
      p.id === projectId
        ? { ...p, linkedFolderName: dirHandle.name, updatedAt: Date.now() }
        : p
    );
    persistRegistryNow(projectId, nextProjects);

    useMockupStore.getState().setIsSyncingFolder(true);
    const res = await syncProjectFromDisk(projectId, { interactive: true });
    useMockupStore.getState().setIsSyncingFolder(false);
    useMockupStore.getState().setFolderSyncNeeded(res.status === 'needs_permission');

    if (res.updatedCount > 0) {
      useMockupStore
        .getState()
        .setToast(`Linked "${dirHandle.name}" · loaded ${res.updatedCount} slot${res.updatedCount === 1 ? '' : 's'}`);
    } else {
      useMockupStore
        .getState()
        .setToast(`Linked "${dirHandle.name}" · no matching names`);
    }
    return 'linked';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    useMockupStore.getState().setToast('Could not link folder');
    return 'cancelled';
  }
}

export async function importFolderFilesFallback(files: FileList | null): Promise<void> {
  if (!files || files.length === 0) return;
  const s = useMockupStore.getState();
  const projectId = s.activeProjectId;
  const explicitMap: Partial<Record<SlotId, string>> = {};
  for (const spec of CD_SLOTS) {
    const fn = s.slots[spec.id].fileName;
    if (fn) explicitMap[spec.id] = fn;
  }
  const matched = matchFileListToSlots(files, explicitMap);
  for (const item of matched) {
    const hadExisting = Boolean(useMockupStore.getState().slots[item.slotId].blob);
    await useMockupStore.getState().setSlotImage(item.slotId, item.file, {
      silent: true,
      preserveTransform: hadExisting,
      fileName: item.fileName,
      skipBlobEvent: true,
    });
    await saveProjectBlob(projectId, item.slotId, item.file);
  }
  const firstRel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
  const folderName = firstRel ? firstRel.split('/')[0] : 'Folder';
  const nextProjects = useMockupStore.getState().projects.map((p) =>
    p.id === projectId
      ? { ...p, linkedFolderName: `${folderName} (cached)`, updatedAt: Date.now() }
      : p
  );
  persistRegistryNow(projectId, nextProjects);
  useMockupStore
    .getState()
    .setToast(
      matched.length > 0
        ? `Loaded ${matched.length} slot${matched.length === 1 ? '' : 's'} from "${folderName}"`
        : `No matching images in "${folderName}"`
    );
}

export async function unlinkFolderFromActiveProject(): Promise<void> {
  const s = useMockupStore.getState();
  const projectId = s.activeProjectId;
  await saveProjectDirHandle(projectId, null);
  const nextProjects = s.projects.map((p) =>
    p.id === projectId ? { ...p, linkedFolderName: null, updatedAt: Date.now() } : p
  );
  persistRegistryNow(projectId, nextProjects);
  useMockupStore.getState().setFolderSyncNeeded(false);
  useMockupStore.getState().setToast('Folder unlinked');
}

export async function syncActiveProjectFromDisk(): Promise<void> {
  const s = useMockupStore.getState();
  const projectId = s.activeProjectId;
  if (s.isSyncingFolder) return;
  s.setIsSyncingFolder(true);
  try {
    const res = await syncProjectFromDisk(projectId, { interactive: true });
    useMockupStore.getState().setFolderSyncNeeded(res.status === 'needs_permission');
    if (res.status === 'synced') {
      useMockupStore
        .getState()
        .setToast(
          res.updatedCount > 0
            ? `Synced ${res.updatedCount} slot${res.updatedCount === 1 ? '' : 's'} from disk`
            : 'Folder up to date (0 matches)'
        );
    } else if (res.status === 'needs_permission') {
      useMockupStore.getState().setToast('Allow read access to sync');
    } else if (res.status === 'no_link') {
      useMockupStore.getState().setToast('No linked folder or files');
    } else {
      useMockupStore.getState().setToast('Sync failed');
    }
  } finally {
    useMockupStore.getState().setIsSyncingFolder(false);
  }
}

export async function pickLocalFileForSlot(slotId: SlotId): Promise<'picked' | 'fallback' | 'cancelled'> {
  if (!isOpenFilePickerSupported()) {
    return 'fallback';
  }
  try {
    const [fileHandle] = await window.showOpenFilePicker!({
      multiple: false,
      types: [
        {
          description: 'Images',
          accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp'] },
        },
      ],
    });
    if (!fileHandle) return 'cancelled';
    const file = await fileHandle.getFile();
    const projectId = useMockupStore.getState().activeProjectId;
    await saveSlotFileHandle(projectId, slotId, fileHandle);
    await useMockupStore.getState().setSlotImage(slotId, file, {
      sourceLabel: 'Linked',
      fileName: file.name,
    });
    return 'picked';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'fallback';
  }
}

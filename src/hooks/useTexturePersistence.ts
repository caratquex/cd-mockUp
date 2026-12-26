import { useEffect, useRef } from 'react';
import {
  buildSettingsSnapshot,
  initializeProjectsRegistry,
  loadProjectIntoStore,
} from '../services/projectManager';
import {
  saveProjectBlob,
  saveProjectSettings,
  saveSlotFileHandle,
} from '../services/projectStorage';
import { useMockupStore } from '../store/useMockupStore';

export function useTexturePersistence() {
  const hydrated = useMockupStore((s) => s.hydrated);
  const activeProjectId = useMockupStore((s) => s.activeProjectId);
  const isSwitchingProject = useMockupStore((s) => s.isSwitchingProject);
  const lastBlobChange = useMockupStore((s) => s.lastBlobChange);
  const lidOpen = useMockupStore((s) => s.lidOpen);
  const discLift = useMockupStore((s) => s.discLift);
  const bookletSlide = useMockupStore((s) => s.bookletSlide);
  const paperStock = useMockupStore((s) => s.paperStock);
  const discInk = useMockupStore((s) => s.discInk);
  const trayColor = useMockupStore((s) => s.trayColor);
  const obiVariant = useMockupStore((s) => s.obiVariant);
  const roomPreset = useMockupStore((s) => s.roomPreset);
  const lightBrightness = useMockupStore((s) => s.lightBrightness);
  const lightAngle = useMockupStore((s) => s.lightAngle);
  const autoRotate = useMockupStore((s) => s.autoRotate);
  const exportScale = useMockupStore((s) => s.exportScale);
  const activeSlot = useMockupStore((s) => s.activeSlot);
  const slots = useMockupStore((s) => s.slots);

  const saveTimerRef = useRef<number | null>(null);

  // Hydrate registry + migrate legacy v1 data + load active project (StrictMode-safe)
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const reg = await initializeProjectsRegistry();
        if (cancelled) return;
        useMockupStore.getState().setProjectsState(reg.activeProjectId, reg.projects);
        await loadProjectIntoStore(reg.activeProjectId);
      } catch {
        // IndexedDB unavailable in private contexts; continue cleanly in-memory
      } finally {
        if (!cancelled) {
          useMockupStore.getState().setHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist individual slot blobs scoped to active project when replaced or cleared
  useEffect(() => {
    if (!hydrated || isSwitchingProject || !lastBlobChange) return;
    const slotId = lastBlobChange.slot;
    const blob = useMockupStore.getState().slots[slotId].blob;
    void saveProjectBlob(activeProjectId, slotId, blob).catch(() => {});
    if (!blob) {
      void saveSlotFileHandle(activeProjectId, slotId, null).catch(() => {});
    }
  }, [hydrated, isSwitchingProject, activeProjectId, lastBlobChange]);

  // Debounced per-project settings persistence
  useEffect(() => {
    if (!hydrated || isSwitchingProject || !activeProjectId) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const payload = buildSettingsSnapshot();
      void saveProjectSettings(activeProjectId, payload).catch(() => {});
      saveTimerRef.current = null;
    }, 200);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    hydrated,
    isSwitchingProject,
    activeProjectId,
    lidOpen,
    discLift,
    bookletSlide,
    paperStock,
    discInk,
    trayColor,
    obiVariant,
    roomPreset,
    lightBrightness,
    lightAngle,
    autoRotate,
    exportScale,
    activeSlot,
    slots,
  ]);
}

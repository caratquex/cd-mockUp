import { useEffect, useRef } from 'react';
import { del, get, set } from 'idb-keyval';
import { CD_SLOTS, type SlotId } from '../config/slots';
import { useMockupStore, type PersistedSettings } from '../store/useMockupStore';

const SETTINGS_KEY = 'cd-mockup:v1:settings';
const BLOB_PREFIX = 'cd-mockup:v1:blob:';

export function useTexturePersistence() {
  const hydrated = useMockupStore((s) => s.hydrated);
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

  // Hydrate once on mount (StrictMode-safe: no one-shot ref blocking remount!)
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const settings = await get<PersistedSettings>(SETTINGS_KEY);
        if (!cancelled && settings) {
          useMockupStore.getState().applyPersistedSettings(settings);
        }
        await Promise.all(
          CD_SLOTS.map(async (spec) => {
            const blob = await get<Blob>(`${BLOB_PREFIX}${spec.id}`);
            if (!cancelled && blob instanceof Blob && blob.size > 0) {
              const savedMeta = settings?.transforms?.[spec.id];
              useMockupStore.getState().hydrateSlotBlob(spec.id, blob, savedMeta);
            }
          })
        );
      } catch {
        // IndexedDB may be unavailable in private contexts; continue cleanly in-memory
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

  // Persist individual slot blobs when replaced or cleared
  useEffect(() => {
    if (!hydrated || !lastBlobChange) return;
    const slotId = lastBlobChange.slot;
    const blob = useMockupStore.getState().slots[slotId].blob;
    const key = `${BLOB_PREFIX}${slotId}`;
    if (blob) {
      void set(key, blob).catch(() => {});
    } else {
      void del(key).catch(() => {});
    }
  }, [hydrated, lastBlobChange]);

  // Debounced settings persistence
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const transforms = {} as PersistedSettings['transforms'];
      for (const spec of CD_SLOTS) {
        const d = slots[spec.id];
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
        };
      }
      const payload: PersistedSettings = {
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
        transforms,
      };
      void set(SETTINGS_KEY, payload).catch(() => {});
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

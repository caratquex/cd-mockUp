import { useEffect } from 'react';
import type { SlotId } from '../config/slots';
import { useMockupStore } from '../store/useMockupStore';

export async function ingestFiles(
  files: FileList | File[] | null | undefined,
  targetSlot?: SlotId,
  sourceLabel = 'Mapped'
): Promise<boolean> {
  if (!files || files.length === 0) return false;
  const list = Array.from(files);
  const imageFile = list.find((f) => f.type.startsWith('image/'));
  if (!imageFile) {
    useMockupStore.getState().setToast('Drop an image file');
    return false;
  }
  const slot = targetSlot ?? useMockupStore.getState().activeSlot;
  await useMockupStore.getState().setSlotImage(slot, imageFile, { sourceLabel });
  return true;
}

export function useClipboardPaste() {
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && (target as HTMLInputElement).type !== 'range') {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const slot = useMockupStore.getState().activeSlot;
            await useMockupStore.getState().setSlotImage(slot, file, { sourceLabel: 'Pasted' });
            return;
          }
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);
}

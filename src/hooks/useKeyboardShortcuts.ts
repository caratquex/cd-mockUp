import { useEffect } from 'react';
import { useMockupStore } from '../store/useMockupStore';

export function useKeyboardShortcuts(onExportPng: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') {
        e.preventDefault();
        onExportPng();
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'))
      ) {
        return;
      }

      if (key === 'h' || e.key === 'Tab') {
        e.preventDefault();
        useMockupStore.getState().toggleUiVisible();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        useMockupStore.getState().toggleLidOpen();
        return;
      }

      if (key === '1' || key === '2' || key === '3' || key === '4' || key === '5') {
        e.preventDefault();
        useMockupStore.getState().triggerCameraPreset(Number(key) as 1 | 2 | 3 | 4 | 5);
        return;
      }

      if (key === 'a') {
        e.preventDefault();
        useMockupStore.getState().toggleAutoRotate();
        return;
      }

      if (key === 'r') {
        e.preventDefault();
        useMockupStore.getState().triggerCameraPreset('reset');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExportPng]);
}

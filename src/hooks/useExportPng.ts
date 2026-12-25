import { useCallback } from 'react';
import { useMockupStore } from '../store/useMockupStore';

type ExporterFn = (scale: 2 | 4) => Promise<void>;

let registeredExporter: ExporterFn | null = null;

export function registerPngExporter(fn: ExporterFn | null) {
  registeredExporter = fn;
}

export function formatExportFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `cd-mockup-${y}${m}${d}-${hh}${mm}${ss}.png`;
}

export function useExportPng() {
  return useCallback(async () => {
    if (!registeredExporter) return;
    const { exportScale, isExporting, setIsExporting, setToast } = useMockupStore.getState();
    if (isExporting) return;
    setIsExporting(true);
    try {
      await registeredExporter(exportScale);
      setToast(`Saved ${exportScale}× PNG`);
    } catch {
      setToast('Export failed');
    } finally {
      setIsExporting(false);
    }
  }, []);
}

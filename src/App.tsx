import { Scene } from './components/canvas/Scene';
import { FloatingPanel } from './components/ui/FloatingPanel';
import { useClipboardPaste } from './hooks/useClipboardPaste';
import { useExportPng } from './hooks/useExportPng';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useTexturePersistence } from './hooks/useTexturePersistence';
import { useMockupStore } from './store/useMockupStore';

export default function App() {
  useTexturePersistence();
  useClipboardPaste();
  const exportPng = useExportPng();
  useKeyboardShortcuts(exportPng);

  const toast = useMockupStore((s) => s.toast);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <Scene />
      <FloatingPanel onExportPng={() => void exportPng()} />
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-none fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-full border border-white/[0.12] bg-[#101114]/86 px-3.5 py-1.5 text-[11.5px] font-medium text-white/90 shadow-lg backdrop-blur-md"
        >
          {toast.message}
        </div>
      )}
    </main>
  );
}

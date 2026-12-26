import { useEffect, useRef, useState, type DragEvent, type PointerEvent, type ReactNode } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  GripHorizontal,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CD_SLOTS,
  OBI_ORDER,
  OBI_VARIANTS,
  formatTrimSpec,
  type DiscInkMode,
  type FitMode,
  type ObiVariant,
  type PaperStock,
  type SlotId,
  type TrayColor,
} from '../../config/slots';
import { ingestFiles } from '../../hooks/useClipboardPaste';
import {
  createProject,
  createReferenceGuideProject,
  deleteProject,
  importFolderFilesFallback,
  linkFolderToActiveProject,
  pickLocalFileForSlot,
  renameProject,
  switchProject,
  syncActiveProjectFromDisk,
  unlinkFolderFromActiveProject,
} from '../../services/projectManager';
import { useMockupStore, type RoomLightingPreset } from '../../store/useMockupStore';

interface FloatingPanelProps {
  onExportPng: () => void;
}

type SectionKey = 'layers' | 'fit' | 'pose' | 'material' | 'lighting';

const PAPER_OPTIONS: { id: PaperStock; label: string }[] = [
  { id: 'silk', label: 'Silk' },
  { id: 'gloss', label: 'Gloss' },
  { id: 'matte', label: 'Matte' },
];

const DISC_OPTIONS: { id: DiscInkMode; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'metallic', label: 'Metal' },
];

const TRAY_OPTIONS: { id: TrayColor; label: string }[] = [
  { id: 'clear', label: 'Clear' },
  { id: 'black', label: 'Black' },
  { id: 'white', label: 'White' },
];

const FIT_OPTIONS: { id: FitMode; label: string }[] = [
  { id: 'cover', label: 'Cover' },
  { id: 'contain', label: 'Contain' },
  { id: 'stretch', label: 'Stretch' },
];

const ROOM_OPTIONS: { id: RoomLightingPreset; label: string }[] = [
  { id: 'studio', label: 'Studio' },
  { id: 'daylight', label: 'Day' },
  { id: 'dark', label: 'Dark' },
];

const SPIN_OPTIONS: { id: 'off' | 'slow'; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'slow', label: 'Slow' },
];

function SectionBlock({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-[9px] border border-white/[0.07] bg-white/[0.03] px-2 py-1.5">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 rounded-[5px] py-0.5 text-[11px] font-medium text-white/72 transition-colors hover:text-white"
      >
        <span className="flex items-center gap-1">
          {open ? (
            <ChevronDown className="h-3 w-3 text-white/45" />
          ) : (
            <ChevronRight className="h-3 w-3 text-white/45" />
          )}
          {title}
        </span>
        {summary && (
          <span className="tabular-nums truncate text-[10px] font-normal text-white/42">
            {summary}
          </span>
        )}
      </button>
      {open && <div className="mt-1.5 flex flex-col gap-1.5">{children}</div>}
    </div>
  );
}

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="w-[46px] shrink-0 text-[11px] font-medium text-white/55">{label}</span>
      <div className="grid flex-1 auto-cols-fr grid-flow-col gap-0.5 rounded-[7px] bg-white/[0.06] p-0.5">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`rounded-[5px] px-1 py-1 text-[10.5px] font-medium transition-colors ${
                active
                  ? 'bg-white/[0.16] text-white'
                  : 'text-white/50 hover:bg-white/[0.06] hover:text-white/80'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-white/58">{label}</span>
        <span className="tabular-nums text-[10.5px] text-white/75">{display}</span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

const CAP = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function FloatingPanel({ onExportPng }: FloatingPanelProps) {
  const activeSlot = useMockupStore((s) => s.activeSlot);
  const slots = useMockupStore((s) => s.slots);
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
  const isExporting = useMockupStore((s) => s.isExporting);
  const uiVisible = useMockupStore((s) => s.uiVisible);
  const projects = useMockupStore((s) => s.projects);
  const activeProjectId = useMockupStore((s) => s.activeProjectId);
  const folderSyncNeeded = useMockupStore((s) => s.folderSyncNeeded);
  const isSyncingFolder = useMockupStore((s) => s.isSyncingFolder);

  const selectSlot = useMockupStore((s) => s.selectSlot);
  const clearSlot = useMockupStore((s) => s.clearSlot);
  const toggleSlotVisibility = useMockupStore((s) => s.toggleSlotVisibility);
  const updateSlotTransform = useMockupStore((s) => s.updateSlotTransform);
  const resetSlotTransform = useMockupStore((s) => s.resetSlotTransform);
  const setLidOpen = useMockupStore((s) => s.setLidOpen);
  const setDiscLift = useMockupStore((s) => s.setDiscLift);
  const setBookletSlide = useMockupStore((s) => s.setBookletSlide);
  const setPaperStock = useMockupStore((s) => s.setPaperStock);
  const setDiscInk = useMockupStore((s) => s.setDiscInk);
  const setTrayColor = useMockupStore((s) => s.setTrayColor);
  const setObiVariant = useMockupStore((s) => s.setObiVariant);
  const setRoomPreset = useMockupStore((s) => s.setRoomPreset);
  const setLightBrightness = useMockupStore((s) => s.setLightBrightness);
  const setLightAngle = useMockupStore((s) => s.setLightAngle);
  const setAutoRotate = useMockupStore((s) => s.setAutoRotate);
  const toggleAutoRotate = useMockupStore((s) => s.toggleAutoRotate);
  const setExportScale = useMockupStore((s) => s.setExportScale);
  const toggleUiVisible = useMockupStore((s) => s.toggleUiVisible);

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    layers: true,
    fit: false,
    pose: false,
    material: false,
    lighting: false,
  });
  const [dragSlot, setDragSlot] = useState<SlotId | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [pos, setPos] = useState({ x: 16, y: 16 });
  const dragStateRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const pickerSlotRef = useRef<SlotId>('front_cover');

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, [uiVisible]);

  useEffect(() => {
    if (!projectMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) {
        setProjectMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [projectMenuOpen]);

  const activeData = slots[activeSlot];
  const activeSpecLabel = formatTrimSpec(activeSlot, obiVariant);
  const hasBleedOption = activeSlot !== 'cd_disc';
  const loadedCount = CD_SLOTS.filter((s) => Boolean(slots[s.id].blob)).length;

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const onResize = () => {
      setPos((p) => {
        const w = panelRef.current?.offsetWidth ?? 252;
        const h = panelRef.current?.offsetHeight ?? 420;
        return {
          x: Math.max(8, Math.min(p.x, window.innerWidth - w - 8)),
          y: Math.max(8, Math.min(p.y, window.innerHeight - Math.min(h, 120) - 8)),
        };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onHeaderPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const onHeaderPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const w = panelRef.current?.offsetWidth ?? 252;
    setPos({
      x: Math.max(8, Math.min(dragStateRef.current.origX + dx, window.innerWidth - w - 8)),
      y: Math.max(8, Math.min(dragStateRef.current.origY + dy, window.innerHeight - 60)),
    });
  };

  const onHeaderPointerUp = () => {
    dragStateRef.current = null;
  };

  const openFilePicker = async (slotId: SlotId) => {
    pickerSlotRef.current = slotId;
    selectSlot(slotId, true);
    const res = await pickLocalFileForSlot(slotId);
    if (res === 'fallback' && fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleLinkFolder = async () => {
    const res = await linkFolderToActiveProject();
    if (res === 'fallback' && folderInputRef.current) {
      folderInputRef.current.value = '';
      folderInputRef.current.click();
    }
  };

  const startRename = () => {
    if (!activeProject) return;
    setProjectMenuOpen(false);
    setRenameDraft(activeProject.name);
    setIsRenaming(true);
  };

  const commitRename = async () => {
    if (!activeProject) {
      setIsRenaming(false);
      return;
    }
    const next = renameDraft.trim();
    setIsRenaming(false);
    if (next && next !== activeProject.name) {
      await renameProject(activeProject.id, next);
    }
  };

  const handleRowDrop = async (e: DragEvent<HTMLDivElement>, slotId: SlotId) => {
    e.preventDefault();
    e.stopPropagation();
    setDragSlot(null);
    await ingestFiles(e.dataTransfer?.files, slotId, 'Dropped');
  };

  const poseSummary = autoRotate
    ? 'Spin'
    : lidOpen > 0.01
      ? `Open ${Math.round(lidOpen * 100)}%`
      : bookletSlide > 0.01
        ? `Book ${Math.round(bookletSlide * 100)}%`
        : discLift > 0.01
          ? `Disc ${Math.round(discLift * 100)}%`
          : 'Closed';

  const lightingSummary = `${roomPreset === 'daylight' ? 'Day' : CAP(roomPreset)} ${Math.round(lightBrightness * 100)}%`;

  if (!uiVisible) {
    return (
      <div className="fixed left-4 top-4 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleUiVisible}
          aria-label="Open controls"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.12] bg-[#101114]/78 text-white/70 shadow-lg backdrop-blur-md transition-colors hover:bg-[#101114]/92 hover:text-white"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleAutoRotate}
          aria-label="Toggle auto-rotate"
          className={`flex h-8 w-8 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition-colors ${
            autoRotate
              ? 'border-[#0d0e11]/20 bg-[#f2f3f7] text-[#0d0e11] hover:bg-white'
              : 'border-white/[0.12] bg-[#101114]/78 text-white/60 hover:bg-[#101114]/92 hover:text-white'
          }`}
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        {/* Compact top-left project switcher pill */}
        <div ref={projectMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setProjectMenuOpen((v) => !v)}
            aria-label="Switch project"
            className="flex h-8 max-w-[168px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101114]/78 px-2.5 text-[11.5px] font-medium text-white/85 shadow-lg backdrop-blur-md transition-colors hover:bg-[#101114]/92 hover:text-white"
          >
            <Folder className="h-3 w-3 shrink-0 text-white/50" />
            <span className="truncate">{activeProject?.name ?? 'Untitled CD'}</span>
            <ChevronDown className="h-3 w-3 shrink-0 text-white/45" />
          </button>

          {projectMenuOpen && (
            <div className="studio-scroll absolute left-0 top-9 z-30 flex max-h-[260px] w-[210px] flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-white/[0.12] bg-[#101114]/94 p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.46)] backdrop-blur-xl">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProjectMenuOpen(false);
                      void switchProject(p.id);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                      isActive
                        ? 'bg-white/[0.12] text-white'
                        : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{p.name}</div>
                      {p.linkedFolderName && (
                        <div className="truncate text-[9.5px] text-white/40">
                          {p.linkedFolderName}
                        </div>
                      )}
                    </div>
                    {isActive && <Check className="h-3 w-3 shrink-0 text-white/80" />}
                  </button>
                );
              })}
              <div className="mt-1 flex flex-col gap-0.5 border-t border-white/[0.08] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createProject();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[7px] px-2 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  New project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createReferenceGuideProject();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[7px] px-2 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <BookOpen className="h-3 w-3" />
                  Reference guide
                </button>
              </div>
            </div>
          )}
        </div>

        {folderSyncNeeded && (
          <button
            type="button"
            onClick={() => void syncActiveProjectFromDisk()}
            aria-label="Sync linked folder"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-[#101114]/86 text-white shadow-lg backdrop-blur-md transition-colors hover:bg-white hover:text-[#0d0e11]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingFolder ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-20 flex max-h-[calc(100vh-32px)] w-[252px] flex-col rounded-[12px] border border-white/[0.11] bg-[#101114]/86 text-[#f1f2f5] shadow-[0_14px_38px_rgba(0,0,0,0.34)] backdrop-blur-xl"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void ingestFiles(e.target.files, pickerSlotRef.current, 'Loaded');
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void importFolderFilesFallback(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drag bar */}
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerUp}
        className="flex cursor-grab items-center justify-between border-b border-white/[0.08] px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="h-3.5 w-3.5 text-white/40" />
          <span className="tabular-nums text-[10.5px] font-medium text-white/60">
            {activeSpecLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={toggleUiVisible}
          aria-label="Hide panel"
          className="flex h-5 w-5 items-center justify-center rounded text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Compact Project & Local Folder strip */}
      <div className="flex flex-col gap-1.5 border-b border-white/[0.08] px-2 py-2">
        <div ref={projectMenuRef} className="relative flex items-center gap-1">
          {isRenaming ? (
            <input
              autoFocus
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitRename();
                if (e.key === 'Escape') setIsRenaming(false);
              }}
              aria-label="Project name"
              className="h-6 min-w-0 flex-1 rounded-[6px] border border-white/25 bg-white/[0.08] px-2 text-[11.5px] font-medium text-white outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setProjectMenuOpen((v) => !v)}
              aria-label="Select project"
              className="flex h-6 min-w-0 flex-1 items-center justify-between gap-1 rounded-[6px] border border-white/[0.08] bg-white/[0.05] px-2 text-[11.5px] font-medium text-white/88 transition-colors hover:bg-white/[0.09] hover:text-white"
            >
              <span className="truncate">{activeProject?.name ?? 'Untitled CD'}</span>
              <ChevronDown className="h-3 w-3 shrink-0 text-white/45" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void createProject()}
            aria-label="New project"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-white/[0.05] text-white/60 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={startRename}
            aria-label="Rename project"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-white/[0.05] text-white/60 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <Pencil className="h-2.5 w-2.5" />
          </button>
          {projects.length > 1 && activeProject && (
            <button
              type="button"
              onClick={() => void deleteProject(activeProject.id)}
              aria-label="Delete project"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-white/[0.05] text-white/50 transition-colors hover:bg-red-500/20 hover:text-red-300"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          )}

          {projectMenuOpen && !isRenaming && (
            <div className="studio-scroll absolute left-0 right-0 top-7 z-30 flex max-h-[220px] flex-col gap-0.5 overflow-y-auto rounded-[9px] border border-white/[0.12] bg-[#121419]/96 p-1 shadow-[0_14px_34px_rgba(0,0,0,0.5)] backdrop-blur-xl">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProjectMenuOpen(false);
                      void switchProject(p.id);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-[6px] px-2 py-1.5 text-left text-[11px] transition-colors ${
                      isActive
                        ? 'bg-white/[0.12] text-white'
                        : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{p.name}</div>
                      {p.linkedFolderName && (
                        <div className="truncate text-[9.5px] text-white/40">
                          {p.linkedFolderName}
                        </div>
                      )}
                    </div>
                    {isActive && <Check className="h-3 w-3 shrink-0 text-white/80" />}
                  </button>
                );
              })}
              <div className="mt-1 flex flex-col gap-0.5 border-t border-white/[0.08] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createProject();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  New project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjectMenuOpen(false);
                    void createReferenceGuideProject();
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <BookOpen className="h-3 w-3" />
                  Reference guide
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Local folder link & 1-click sync */}
        {activeProject?.linkedFolderName ? (
          <div className="flex items-center justify-between gap-1 rounded-[6px] bg-white/[0.04] px-2 py-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Folder className="h-3 w-3 shrink-0 text-white/50" />
              <span className="truncate text-[10.5px] text-white/70">
                {activeProject.linkedFolderName}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => void syncActiveProjectFromDisk()}
                aria-label="Sync local folder"
                className={`flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  folderSyncNeeded
                    ? 'bg-white/[0.2] text-white hover:bg-white/[0.28]'
                    : 'bg-white/[0.06] text-white/65 hover:bg-white/[0.14] hover:text-white'
                }`}
              >
                <RefreshCw className={`h-2.5 w-2.5 ${isSyncingFolder ? 'animate-spin' : ''}`} />
                Sync
              </button>
              <button
                type="button"
                onClick={() => void unlinkFolderFromActiveProject()}
                aria-label="Unlink folder"
                className="flex h-4 w-4 items-center justify-center rounded text-white/35 transition-colors hover:bg-white/[0.1] hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleLinkFolder()}
            className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-dashed border-white/[0.12] bg-white/[0.02] py-1 text-[10.5px] font-medium text-white/58 transition-colors hover:border-white/[0.25] hover:bg-white/[0.06] hover:text-white/90"
          >
            <FolderOpen className="h-3 w-3" />
            Link local folder
          </button>
        )}
      </div>

      {/* Organized collapsible section blocks */}
      <div className="studio-scroll flex flex-col gap-1.5 overflow-y-auto px-2 py-2">
        {/* 1. Layers */}
        <SectionBlock
          title="Layers"
          summary={`${loadedCount}/${CD_SLOTS.length}`}
          open={openSections.layers}
          onToggle={() => toggleSection('layers')}
        >
          <div className="flex flex-col gap-0.5">
            {CD_SLOTS.map((slot) => {
              const data = slots[slot.id];
              const active = activeSlot === slot.id;
              const isDragTarget = dragSlot === slot.id;
              const isObiOff = slot.id === 'obi_strip' && obiVariant === 'off';

              return (
                <div
                  key={slot.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectSlot(slot.id, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectSlot(slot.id, true);
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragSlot !== slot.id) setDragSlot(slot.id);
                  }}
                  onDragLeave={() => {
                    if (dragSlot === slot.id) setDragSlot(null);
                  }}
                  onDrop={(e) => {
                    void handleRowDrop(e, slot.id);
                  }}
                  className={`group flex items-center gap-2 rounded-[7px] px-1.5 py-1 transition-colors ${
                    isDragTarget
                      ? 'bg-white/[0.18] ring-1 ring-white/50'
                      : active
                        ? 'bg-white/[0.10] ring-1 ring-white/[0.16]'
                        : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openFilePicker(slot.id);
                    }}
                    aria-label={`Upload ${slot.label}`}
                    className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[5px] border border-white/[0.12] bg-white/[0.05] transition-colors hover:border-white/35"
                  >
                    {data.previewUrl ? (
                      <img
                        src={data.previewUrl}
                        alt={slot.label}
                        className={`h-full w-full object-cover transition-opacity ${
                          data.visible ? 'opacity-100' : 'opacity-35'
                        }`}
                      />
                    ) : (
                      <ImagePlus className="h-3 w-3 text-white/35" />
                    )}
                  </button>

                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                        active ? 'bg-white' : 'bg-transparent'
                      }`}
                    />
                    <span
                      className={`truncate text-[12px] font-medium transition-opacity ${
                        isObiOff || (data.blob && !data.visible)
                          ? 'text-white/35'
                          : active
                            ? 'text-white'
                            : 'text-white/72'
                      }`}
                    >
                      {slot.label}
                    </span>
                  </div>

                  {data.trimBleed && data.blob && (
                    <span className="text-[9.5px] font-medium text-white/45">Trim</span>
                  )}

                  {data.blob && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSlotVisibility(slot.id);
                        }}
                        aria-label={data.visible ? `Hide ${slot.label}` : `Show ${slot.label}`}
                        className={`flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-white/[0.10] hover:text-white ${
                          data.visible ? 'text-white/45' : 'text-white/80'
                        }`}
                      >
                        {data.visible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearSlot(slot.id);
                        }}
                        aria-label={`Clear ${slot.label}`}
                        className="flex h-5 w-5 items-center justify-center rounded text-white/35 transition-colors hover:bg-white/[0.10] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionBlock>

        {/* 2. Fit & Crop */}
        <SectionBlock
          title="Fit & Crop"
          summary={activeData.autoBleedDetected ? 'Bleed auto' : CAP(activeData.fit)}
          open={openSections.fit}
          onToggle={() => toggleSection('fit')}
        >
          <SegmentedRow
            label="Fit"
            value={activeData.fit}
            options={FIT_OPTIONS}
            onChange={(fit) => updateSlotTransform(activeSlot, { fit })}
          />

          {hasBleedOption && (
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-white/55">Bleed 3mm</span>
              <button
                type="button"
                onClick={() =>
                  updateSlotTransform(activeSlot, { trimBleed: !activeData.trimBleed })
                }
                className={`rounded-[5px] px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                  activeData.trimBleed
                    ? 'bg-white/[0.18] text-white'
                    : 'bg-white/[0.06] text-white/50 hover:text-white/80'
                }`}
              >
                {activeData.trimBleed ? 'On' : 'Off'}
              </button>
            </div>
          )}

          <SliderRow
            label="Scale"
            value={activeData.scale}
            min={0.5}
            max={2.5}
            step={0.01}
            display={`${Math.round(activeData.scale * 100)}%`}
            onChange={(scale) => updateSlotTransform(activeSlot, { scale })}
          />
          <SliderRow
            label="Offset X"
            value={activeData.offsetX}
            min={-0.5}
            max={0.5}
            step={0.005}
            display={`${activeData.offsetX >= 0 ? '+' : ''}${(activeData.offsetX * 100).toFixed(0)}%`}
            onChange={(offsetX) => updateSlotTransform(activeSlot, { offsetX })}
          />
          <SliderRow
            label="Offset Y"
            value={activeData.offsetY}
            min={-0.5}
            max={0.5}
            step={0.005}
            display={`${activeData.offsetY >= 0 ? '+' : ''}${(activeData.offsetY * 100).toFixed(0)}%`}
            onChange={(offsetY) => updateSlotTransform(activeSlot, { offsetY })}
          />
          <button
            type="button"
            onClick={() => resetSlotTransform(activeSlot)}
            className="flex items-center justify-center gap-1 rounded-[6px] bg-white/[0.06] py-1 text-[10.5px] font-medium text-white/65 transition-colors hover:bg-white/[0.12] hover:text-white"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset
          </button>
        </SectionBlock>

        {/* 3. Pose & Turntable */}
        <SectionBlock
          title="Pose"
          summary={poseSummary}
          open={openSections.pose}
          onToggle={() => toggleSection('pose')}
        >
          <SliderRow
            label="Open"
            value={lidOpen}
            display={`${Math.round(lidOpen * 100)}%`}
            onChange={setLidOpen}
          />
          <SliderRow
            label="Disc"
            value={discLift}
            display={`${Math.round(discLift * 100)}%`}
            onChange={setDiscLift}
          />
          <SliderRow
            label="Booklet"
            value={bookletSlide}
            display={`${Math.round(bookletSlide * 100)}%`}
            onChange={setBookletSlide}
          />
          <SegmentedRow
            label="Spin"
            value={autoRotate ? 'slow' : 'off'}
            options={SPIN_OPTIONS}
            onChange={(mode) => setAutoRotate(mode === 'slow')}
          />
        </SectionBlock>

        {/* 4. Material & Print Finishes */}
        <SectionBlock
          title="Material"
          summary={`${CAP(paperStock)} · ${CAP(trayColor)}`}
          open={openSections.material}
          onToggle={() => toggleSection('material')}
        >
          <SegmentedRow
            label="Paper"
            value={paperStock}
            options={PAPER_OPTIONS}
            onChange={setPaperStock}
          />
          <SegmentedRow
            label="Disc"
            value={discInk}
            options={DISC_OPTIONS}
            onChange={setDiscInk}
          />
          <SegmentedRow
            label="Tray"
            value={trayColor}
            options={TRAY_OPTIONS}
            onChange={setTrayColor}
          />
          <SegmentedRow
            label="Obi"
            value={obiVariant}
            options={OBI_ORDER.map((id: ObiVariant) => ({
              id,
              label: id === 'off' ? 'Off' : OBI_VARIANTS[id].label,
            }))}
            onChange={setObiVariant}
          />
        </SectionBlock>

        {/* 5. Room Environment Lighting */}
        <SectionBlock
          title="Lighting"
          summary={lightingSummary}
          open={openSections.lighting}
          onToggle={() => toggleSection('lighting')}
        >
          <SegmentedRow
            label="Room"
            value={roomPreset}
            options={ROOM_OPTIONS}
            onChange={setRoomPreset}
          />
          <SliderRow
            label="Light"
            value={lightBrightness}
            min={0.5}
            max={2.0}
            step={0.01}
            display={`${Math.round(lightBrightness * 100)}%`}
            onChange={setLightBrightness}
          />
          <SliderRow
            label="Angle"
            value={lightAngle}
            min={0}
            max={360}
            step={1}
            display={`${Math.round(lightAngle)}°`}
            onChange={setLightAngle}
          />
        </SectionBlock>
      </div>

      {/* Footer export CTA */}
      <div className="flex items-center gap-1.5 border-t border-white/[0.08] px-2.5 py-2.5">
        <div className="flex shrink-0 gap-0.5 rounded-[7px] bg-white/[0.06] p-0.5">
          {([2, 4] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setExportScale(s)}
              className={`tabular-nums rounded-[5px] px-1.5 py-1.5 text-[10.5px] font-semibold transition-colors ${
                exportScale === s
                  ? 'bg-white/[0.18] text-white'
                  : 'text-white/50 hover:text-white/80'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onExportPng}
          disabled={isExporting}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#f2f3f7] py-1.5 text-[12px] font-semibold text-[#0d0e11] transition-colors hover:bg-white disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {isExporting ? 'Saving…' : 'Save PNG'}
        </button>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, FolderPlus, X } from 'lucide-react';
import type { CreateFoldersPayload } from '../types/desktopBridge';
import type { WorkFolderTemplate } from '../types/orders';

interface CreateFoldersModalProps {
  payload: CreateFoldersPayload | null;
  templates: WorkFolderTemplate[];
  initialTemplateId: string;
  openAfterCreate: boolean;
  isSubmitting: boolean;
  standalone?: boolean;
  onSelectTemplate: (templateId: string) => void;
  onToggleOpenAfterCreate: (open: boolean) => void;
  onConfirm: (
    basePath: string,
    dateSubfolder: string | null,
    folders: string[],
    openAfterCreate: boolean
  ) => void;
  onClose: () => void;
  onResizeWindow?: (height: number) => void;
}

function getTodayDdMmYy(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = String(now.getFullYear()).slice(-2);
  return `${dd}-${mm}-${yy}`;
}

export function CreateFoldersModal({
  payload,
  templates,
  initialTemplateId,
  openAfterCreate,
  isSubmitting,
  standalone = false,
  onSelectTemplate,
  onToggleOpenAfterCreate,
  onConfirm,
  onClose,
  onResizeWindow,
}: CreateFoldersModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialTemplateId);
  const [withDate, setWithDate] = useState(true);
  const [dateValue, setDateValue] = useState(() => getTodayDdMmYy());
  const [disabledFolders, setDisabledFolders] = useState<Set<string>>(() => new Set());
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyContentRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const onResizeWindowRef = useRef(onResizeWindow);
  onResizeWindowRef.current = onResizeWindow;
  const dragSelectRef = useRef<{
    active: boolean;
    visited: Set<string>;
  }>({
    active: false,
    visited: new Set(),
  });

  const activeTemplate = useMemo(() => {
    return (
      templates.find((t) => t.id === selectedId) ??
      templates[0] ?? {
        id: 'default',
        name: 'Стандартний',
        withDateByDefault: true,
        folders: [],
      }
    );
  }, [templates, selectedId]);

  useEffect(() => {
    if (!payload) return;
    const tpl =
      templates.find((t) => t.id === initialTemplateId) ?? templates[0];
    setSelectedId(tpl?.id ?? 'default');
    setWithDate(tpl ? tpl.withDateByDefault : true);
    setDateValue(getTodayDdMmYy());
    setDisabledFolders(new Set());
    const t = window.setTimeout(() => {
      if (tpl ? tpl.withDateByDefault : true) {
        dateInputRef.current?.focus();
        dateInputRef.current?.select();
      }
    }, 30);
    return () => window.clearTimeout(t);
  }, [payload, initialTemplateId, templates]);

  useEffect(() => {
    if (!payload) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [payload, onClose]);

  useEffect(() => {
    if (!payload) return;
    const stopDrag = () => {
      dragSelectRef.current.active = false;
      dragSelectRef.current.visited.clear();
    };
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('blur', stopDrag);
    return () => {
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('blur', stopDrag);
    };
  }, [payload]);

  useEffect(() => {
    if (!standalone || !payload) return;
    const headerEl = headerRef.current;
    const bodyEl = bodyContentRef.current;
    const footerEl = footerRef.current;
    if (!headerEl || !bodyEl || !footerEl) return;

    let rafId = 0;
    const measureAndResize = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const resize = onResizeWindowRef.current;
        if (!resize) return;
        const totalHeight =
          Math.ceil(headerEl.getBoundingClientRect().height) +
          Math.ceil(bodyEl.getBoundingClientRect().height) +
          Math.ceil(footerEl.getBoundingClientRect().height) +
          2;
        resize(totalHeight);
      });
    };

    measureAndResize();

    if (typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(rafId);
    }

    const observer = new ResizeObserver(measureAndResize);
    observer.observe(headerEl);
    observer.observe(bodyEl);
    observer.observe(footerEl);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [
    standalone,
    payload,
    withDate,
    activeTemplate.id,
    activeTemplate.folders.length,
    templates.length,
  ]);

  if (!payload) return null;

  const handleChooseTemplate = (tpl: WorkFolderTemplate) => {
    setSelectedId(tpl.id);
    setWithDate(tpl.withDateByDefault);
    setDisabledFolders(new Set());
    onSelectTemplate(tpl.id);
    if (tpl.withDateByDefault) {
      window.setTimeout(() => {
        dateInputRef.current?.focus();
        dateInputRef.current?.select();
      }, 10);
    }
  };

  const toggleSubfolder = (sub: string) => {
    setDisabledFolders((prev) => {
      const next = new Set(prev);
      if (next.has(sub)) {
        next.delete(sub);
      } else {
        next.add(sub);
      }
      return next;
    });
  };

  const selectOnlySubfolder = (sub: string) => {
    setDisabledFolders(
      new Set(activeTemplate.folders.filter((item) => item !== sub))
    );
  };

  const handleContainerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragSelectRef.current.active = true;
    dragSelectRef.current.visited.clear();
  };

  const handleChipMouseDown = (
    e: React.MouseEvent<HTMLButtonElement>,
    sub: string
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragSelectRef.current.active = true;
    dragSelectRef.current.visited = new Set([sub]);
    toggleSubfolder(sub);
  };

  const handleChipMouseEnter = (
    e: React.MouseEvent<HTMLButtonElement>,
    sub: string
  ) => {
    if (!dragSelectRef.current.active) return;
    if ((e.buttons & 1) === 0) {
      dragSelectRef.current.active = false;
      dragSelectRef.current.visited.clear();
      return;
    }
    if (dragSelectRef.current.visited.has(sub)) return;
    dragSelectRef.current.visited.add(sub);
    toggleSubfolder(sub);
  };

  const selectedFolders = activeTemplate.folders.filter(
    (sub) => !disabledFolders.has(sub)
  );

  const trimmedDate = dateValue.trim();
  const canSubmit =
    !isSubmitting &&
    (withDate ? trimmedDate.length > 0 : selectedFolders.length > 0);

  const handleSubmit = () => {
    if (!canSubmit) return;
    onConfirm(
      payload.basePath,
      withDate ? trimmedDate : null,
      selectedFolders,
      openAfterCreate
    );
  };

  const card = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        standalone
          ? 'h-screen w-screen bg-[#0E1014] border border-[#1E212B] flex flex-col overflow-hidden'
          : 'w-full max-w-[480px] max-h-[85vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden'
      }
    >
      <div
        ref={headerRef}
        className={`flex items-center justify-between gap-3 px-4 py-3 border-b border-[#181B23] shrink-0 ${
          standalone ? 'app-region-drag select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FolderPlus className="w-4 h-4 text-[#06B6D4] shrink-0" />
          <h2
            id="create-folders-title"
            className="text-[14px] font-semibold text-[#F4F4F5] truncate"
          >
            Створити робочі папки
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити"
          className="app-region-no-drag p-1 rounded-md text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <div ref={bodyContentRef} className="p-4 space-y-3.5">
        {/* Base folder info */}
        <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] px-3 py-2 space-y-0.5">
          <div className="text-[12.5px] font-semibold text-[#F4F4F5] truncate font-mono">
            {payload.folderName}
          </div>
          <div
            title={payload.basePath}
            className="text-[11px] font-mono text-[#6B7280] truncate"
          >
            {payload.basePath}
          </div>
        </div>

        {/* Template selector */}
        {templates.length > 1 && (
          <div className="space-y-1.5">
            <span className="text-[11.5px] text-[#8E95A5]">Шаблон:</span>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => {
                const active = tpl.id === activeTemplate.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleChooseTemplate(tpl)}
                    className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium transition-colors border ${
                      active
                        ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border-[rgba(6,182,212,0.38)]'
                        : 'bg-[#090A0D] text-[#8E95A5] border-[#1E212B] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode toggle: With date vs Without date */}
        <div
          role="group"
          aria-label="Режим створення папок"
          className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
        >
          <button
            type="button"
            onClick={() => {
              setWithDate(true);
              window.setTimeout(() => dateInputRef.current?.focus(), 10);
            }}
            aria-pressed={withDate}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] transition-colors ${
              withDate
                ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            З датою
          </button>
          <button
            type="button"
            onClick={() => setWithDate(false)}
            aria-pressed={!withDate}
            className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] transition-colors ${
              !withDate
                ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            Без дати
          </button>
        </div>

        {/* Date input */}
        {withDate && (
          <div className="space-y-1">
            <label
              htmlFor="work-folder-date-input"
              className="flex items-center gap-1.5 text-[12px] font-medium text-[#D4D4D8]"
            >
              <Calendar className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>Папка дати (ДД-ММ-РР)</span>
            </label>
            <input
              id="work-folder-date-input"
              ref={dateInputRef}
              type="text"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canSubmit) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="03-12-26"
              className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[13px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
            />
          </div>
        )}

        {/* Subfolders toggle chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-[#8E95A5]">
              Будуть створені підпапки ({activeTemplate.name}):
            </span>
            {activeTemplate.folders.length > 0 && (
              <span className="text-[11px] font-mono-tabular text-[#6B7280]">
                {selectedFolders.length}/{activeTemplate.folders.length}
              </span>
            )}
          </div>
          <div
            onMouseDown={handleContainerMouseDown}
            className="flex flex-wrap gap-1.5 select-none"
          >
            {activeTemplate.folders.length === 0 ? (
              <span className="text-[11.5px] text-[#6B7280] italic">
                У шаблоні немає підпапок
              </span>
            ) : (
              activeTemplate.folders.map((sub) => {
                const enabled = !disabledFolders.has(sub);
                return (
                  <button
                    key={sub}
                    type="button"
                    onMouseDown={(e) => handleChipMouseDown(e, sub)}
                    onMouseEnter={(e) => handleChipMouseEnter(e, sub)}
                    onClick={(e) => {
                      if (e.detail === 0) {
                        toggleSubfolder(sub);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      selectOnlySubfolder(sub);
                    }}
                    aria-pressed={enabled}
                    title={
                      enabled
                        ? `Клік або провести з ЛКМ — вимкнути «${sub}»; подвійний клік — залишити лише цю`
                        : `Клік або провести з ЛКМ — увімкнути «${sub}»; подвійний клік — залишити лише цю`
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-mono border transition-colors select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                      enabled
                        ? 'bg-[rgba(6,182,212,0.14)] border-[rgba(6,182,212,0.4)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)]'
                        : 'bg-[#090A0D] border-[#1E212B] text-[#6B7280] line-through hover:text-[#9CA3AF] hover:border-[#262B38]'
                    }`}
                  >
                    {enabled && <Check className="w-3 h-3 text-[#06B6D4] shrink-0" />}
                    <span>{sub}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Open created folder checkbox */}
        <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={openAfterCreate}
            onChange={(e) => onToggleOpenAfterCreate(e.target.checked)}
            className="accent-[#06B6D4] w-3.5 h-3.5"
          />
          <span className="text-[12px] text-[#D4D4D8]">
            Відкрити створену папку в Провіднику
          </span>
        </label>
        </div>
      </div>

      <div
        ref={footerRef}
        className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#181B23] bg-[#090A0D] shrink-0"
      >
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
        >
          Скасувати
        </button>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(6,182,212,0.16)] border border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)] transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <Check className="w-3.5 h-3.5 text-[#06B6D4]" />
          <span>{isSubmitting ? 'Створення...' : 'Створити'}</span>
        </button>
      </div>
    </div>
  );

  if (standalone) {
    return card;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-folders-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      {card}
    </div>
  );
}

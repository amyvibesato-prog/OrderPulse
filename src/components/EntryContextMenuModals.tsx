import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Banknote, Check, Clock, Copy, FolderOpen, Pencil, StickyNote, Timer, Trash2, X } from 'lucide-react';
import type { OrderEntryMutation } from '../types/desktopBridge';
import type { OrderEntry } from '../types/orders';

export interface EntryContextMenuState {
  entry: OrderEntry;
  x: number;
  y: number;
}

export type EntryDialogMode = 'set-amount' | 'set-note' | 'set-timer' | 'set-stopwatch' | 'edit' | 'delete';

export interface EntryDialogState {
  mode: EntryDialogMode;
  entry: OrderEntry;
}

interface EntryContextMenuProps {
  menu: EntryContextMenuState | null;
  onAction: (mode: EntryDialogMode, entry: OrderEntry) => void;
  onClose: () => void;
}

export function EntryContextMenu({
  menu,
  onAction,
  onClose,
}: EntryContextMenuProps) {
  useEffect(() => {
    if (!menu) return;
    const handleClick = () => onClose();
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('click', handleClick);
    window.addEventListener('scroll', handleClick, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handleClick);
      window.removeEventListener('scroll', handleClick, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const menuWidth = 186;
  const menuHeight = 224;
  const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, menu.x));
  const top = Math.max(8, Math.min(window.innerHeight - menuHeight - 8, menu.y));

  return (
    <div
      role="menu"
      style={{ left: `${left}px`, top: `${top}px`, width: `${menuWidth}px` }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 bg-[#151820] border border-[#262B38] rounded-[8px] shadow-2xl py-1 overflow-hidden"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('set-amount', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E2330] transition-colors text-left"
      >
        <Banknote className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
        <span>Вписати суму</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('set-note', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E2330] transition-colors text-left"
      >
        <StickyNote className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
        <span>Нотатка</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('set-timer', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E2330] transition-colors text-left"
      >
        <Timer className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
        <span>Таймер</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('set-stopwatch', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E2330] transition-colors text-left"
      >
        <Clock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
        <span>Секундомір</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('edit', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E2330] transition-colors text-left"
      >
        <Pencil className="w-3.5 h-3.5 text-[#06B6D4] shrink-0" />
        <span>Редагувати</span>
      </button>
      <div className="my-1 border-t border-[#1E212B]" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onAction('delete', menu.entry);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-[12.5px] font-medium text-[#F87171] hover:bg-[#EF4444]/15 transition-colors text-left"
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" />
        <span>Видалити</span>
      </button>
    </div>
  );
}

interface EntryActionModalProps {
  dialog: EntryDialogState | null;
  isSubmitting: boolean;
  onOpenPath?: (targetPath: string) => void;
  onCopyExtraPath?: (text: string) => void;
  onSubmit: (mutation: OrderEntryMutation) => void;
  onClose: () => void;
}

function parseAmountInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100) / 100;
}

export function EntryActionModal({
  dialog,
  isSubmitting,
  onOpenPath,
  onCopyExtraPath,
  onSubmit,
  onClose,
}: EntryActionModalProps) {
  const [titleValue, setTitleValue] = useState('');
  const [pathValue, setPathValue] = useState('');
  const [amountValue, setAmountValue] = useState('');
  const [noteValue, setNoteValue] = useState('');
  const [extraPathValue, setExtraPathValue] = useState('');
  const [copiedExtra, setCopiedExtra] = useState(false);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    if (!dialog || dialog.mode !== 'set-note') return;
    const el = noteTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = Math.max(160, Math.round(window.innerHeight * 0.55));
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(84, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [dialog, noteValue]);

  useEffect(() => {
    if (!dialog) return;
    setTitleValue(dialog.entry.rawTitle);
    setPathValue(dialog.entry.networkPath ?? '');
    setAmountValue(
      dialog.entry.amount !== null ? String(dialog.entry.amount) : ''
    );
    setNoteValue(dialog.entry.note ?? '');
    setExtraPathValue(dialog.entry.extraPath ?? '');
    setCopiedExtra(false);

    const t = window.setTimeout(() => {
      if (dialog.mode === 'set-amount') {
        amountInputRef.current?.focus();
        amountInputRef.current?.select();
      } else if (dialog.mode === 'set-note') {
        noteTextareaRef.current?.focus();
      } else if (dialog.mode === 'edit') {
        titleInputRef.current?.focus();
      }
    }, 30);
    return () => window.clearTimeout(t);
  }, [dialog]);

  useLayoutEffect(() => {
    if (!dialog || dialog.mode !== 'set-note') return;
    const el = noteTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = Math.max(160, Math.round(window.innerHeight * 0.55));
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(84, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [dialog, noteValue]);

  useEffect(() => {
    if (!dialog) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dialog, onClose]);

  if (!dialog) return null;

  const { mode, entry } = dialog;
  const fileName = entry.fileName || `${entry.date}.md`;

  const handleConfirm = () => {
    if (isSubmitting) return;
    if (mode === 'delete') {
      onSubmit({
        action: 'delete',
        fileName,
        lineNumber: entry.lineNumber,
        rawTitle: entry.rawTitle,
      });
      return;
    }
    if (mode === 'set-amount') {
      onSubmit({
        action: 'set-amount',
        fileName,
        lineNumber: entry.lineNumber,
        rawTitle: entry.rawTitle,
        amount: parseAmountInput(amountValue),
      });
      return;
    }
    if (mode === 'set-note') {
      onSubmit({
        action: 'set-note',
        fileName,
        lineNumber: entry.lineNumber,
        rawTitle: entry.rawTitle,
        note: noteValue.trim() || null,
        extraPath: extraPathValue.trim() || null,
      });
      return;
    }
    if (!titleValue.trim()) return;
    onSubmit({
      action: 'edit',
      fileName,
      lineNumber: entry.lineNumber,
      rawTitle: entry.rawTitle,
      newTitle: titleValue.trim(),
      newNetworkPath: pathValue.trim() || null,
      newAmount: parseAmountInput(amountValue),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          mode === 'set-note' ? 'max-w-[540px]' : 'max-w-[440px]'
        } max-h-[88vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#181B23] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'set-amount' && (
              <Banknote className="w-4 h-4 text-[#10B981] shrink-0" />
            )}
            {mode === 'set-note' && (
              <StickyNote className="w-4 h-4 text-[#A78BFA] shrink-0" />
            )}
            {mode === 'edit' && (
              <Pencil className="w-4 h-4 text-[#06B6D4] shrink-0" />
            )}
            {mode === 'delete' && (
              <Trash2 className="w-4 h-4 text-[#F87171] shrink-0" />
            )}
            <h3 className="text-[14px] font-semibold text-[#F4F4F5] truncate">
              {mode === 'set-amount'
                ? 'Вписати суму'
                : mode === 'set-note'
                  ? 'Нотатка до замовлення'
                  : mode === 'edit'
                    ? 'Редагувати запис'
                    : 'Видалити запис'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="p-1 rounded-md text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-3">
          {mode === 'delete' ? (
            <div className="space-y-2">
              <p className="text-[12.5px] text-[#D4D4D8] leading-snug">
                Видалити цей запис із файлу{' '}
                <span className="font-mono text-[#F4F4F5]">{fileName}</span>?
              </p>
              <div className="bg-[#090A0D] border border-[#181B23] rounded-[7px] px-3 py-2 font-mono text-[12px] text-[#8E95A5] break-all">
                {entry.rawTitle}
              </div>
            </div>
          ) : mode === 'set-amount' ? (
            <>
              <div className="bg-[#090A0D] border border-[#181B23] rounded-[7px] px-3 py-2 font-mono text-[12px] text-[#D4D4D8] truncate">
                {entry.rawTitle}
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="entry-amount-input"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Сума в гривнях (залиште порожнім, щоб прибрати)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="entry-amount-input"
                    ref={amountInputRef}
                    type="text"
                    inputMode="decimal"
                    value={amountValue}
                    onChange={(e) => setAmountValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirm();
                      }
                    }}
                    placeholder="напр. 1500"
                    className="flex-1 bg-[#050505] border border-[#1E212B] focus:border-[#10B981] rounded-[7px] px-3 py-1.5 text-[13px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                  />
                  <span className="text-[14px] font-semibold text-[#10B981]">₴</span>
                </div>
              </div>
            </>
          ) : mode === 'set-note' ? (
            <>
              <div className="bg-[#090A0D] border border-[#181B23] rounded-[7px] px-3 py-2 font-mono text-[12px] text-[#D4D4D8] truncate">
                {entry.rawTitle}
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="entry-note-input"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Текст нотатки (залиште порожнім, щоб прибрати)
                </label>
                <textarea
                  id="entry-note-input"
                  ref={noteTextareaRef}
                  rows={3}
                  value={noteValue}
                  onChange={(e) => setNoteValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleConfirm();
                    }
                  }}
                  placeholder="Напр.: узгодити колір з клієнтом, друк на крейдованому..."
                  className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#A78BFA] rounded-[7px] px-3 py-2 text-[12.5px] leading-relaxed text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none resize-none custom-scrollbar"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="entry-extra-path-input"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Додатковий шлях (необов&apos;язково)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="entry-extra-path-input"
                    type="text"
                    value={extraPathValue}
                    onChange={(e) => setExtraPathValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirm();
                      }
                    }}
                    placeholder="\\Dyno\... або локальний шлях"
                    className="flex-1 min-w-0 bg-[#050505] border border-[#1E212B] focus:border-[#A78BFA] rounded-[7px] px-3 py-1.5 text-[12px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                  />
                  {extraPathValue.trim() && (
                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenPath && (
                        <button
                          type="button"
                          onClick={() => onOpenPath(extraPathValue.trim())}
                          title="Відкрити додатковий шлях у Провіднику"
                          aria-label="Відкрити додатковий шлях у Провіднику"
                          className="p-1.5 rounded-[7px] border border-[#1E212B] bg-[#090A0D] text-[#8E95A5] hover:text-[#A78BFA] hover:border-[#A78BFA]/40 transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onCopyExtraPath && (
                        <button
                          type="button"
                          onClick={() => {
                            onCopyExtraPath(extraPathValue.trim());
                            setCopiedExtra(true);
                            window.setTimeout(() => setCopiedExtra(false), 1400);
                          }}
                          title="Копіювати додатковий шлях"
                          aria-label="Копіювати додатковий шлях"
                          className="p-1.5 rounded-[7px] border border-[#1E212B] bg-[#090A0D] text-[#8E95A5] hover:text-[#A78BFA] hover:border-[#A78BFA]/40 transition-colors"
                        >
                          {copiedExtra ? (
                            <Check className="w-3.5 h-3.5 text-[#A78BFA]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <label
                  htmlFor="entry-edit-title"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Заголовок запису
                </label>
                <input
                  id="entry-edit-title"
                  ref={titleInputRef}
                  type="text"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirm();
                    }
                  }}
                  className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="entry-edit-path"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Мережевий шлях
                </label>
                <input
                  id="entry-edit-path"
                  type="text"
                  value={pathValue}
                  onChange={(e) => setPathValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirm();
                    }
                  }}
                  placeholder="\\Dyno\..."
                  className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="entry-edit-amount"
                  className="text-[12px] font-medium text-[#8E95A5]"
                >
                  Сума (₴)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="entry-edit-amount"
                    type="text"
                    inputMode="decimal"
                    value={amountValue}
                    onChange={(e) => setAmountValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirm();
                      }
                    }}
                    placeholder="необов'язково"
                    className="flex-1 bg-[#050505] border border-[#1E212B] focus:border-[#10B981] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                  />
                  <span className="text-[13px] font-semibold text-[#10B981]">₴</span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#181B23] bg-[#090A0D] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
          >
            Скасувати
          </button>
          <button
            type="button"
            disabled={isSubmitting || (mode === 'edit' && !titleValue.trim())}
            onClick={handleConfirm}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium border transition-colors disabled:opacity-40 ${
              mode === 'delete'
                ? 'bg-[#EF4444]/15 border-[#EF4444]/45 text-[#F87171] hover:bg-[#EF4444]/25'
                : mode === 'set-amount'
                  ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981] hover:bg-[#10B981]/25'
                  : mode === 'set-note'
                    ? 'bg-[#A78BFA]/15 border-[#A78BFA]/45 text-[#C4B5FD] hover:bg-[#A78BFA]/25'
                    : 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)]'
            }`}
          >
            {mode === 'delete' ? (
              <Trash2 className="w-3.5 h-3.5" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>
              {isSubmitting
                ? 'Збереження...'
                : mode === 'delete'
                  ? 'Видалити'
                  : 'Зберегти'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

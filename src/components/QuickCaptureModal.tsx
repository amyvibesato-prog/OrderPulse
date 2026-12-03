import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FolderPlus, X } from 'lucide-react';
import type { CaptureTarget, QuickCapturePayload } from '../types/desktopBridge';
import { buildCapturedOrderBlocks } from '../utils/dailyNoteWriter';

interface QuickCaptureModalProps {
  payload: QuickCapturePayload | null;
  isSubmitting: boolean;
  onConfirm: (target: CaptureTarget, blockText: string) => void;
  onClose: () => void;
}

type InputMode = 'manual' | 'count';

export function QuickCaptureModal({
  payload,
  isSubmitting,
  onConfirm,
  onClose,
}: QuickCaptureModalProps) {
  const [target, setTarget] = useState<CaptureTarget>('orders');
  const [mode, setMode] = useState<InputMode>('manual');
  const [manualValue, setManualValue] = useState('1');
  const [countValue, setCountValue] = useState('');
  const [inPrintFolderConfirmed, setInPrintFolderConfirmed] = useState(false);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const countInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!payload) return;
    setTarget(payload.target);
    setMode('manual');
    setManualValue('1');
    setCountValue('');
    setInPrintFolderConfirmed(false);
    const t = window.setTimeout(() => {
      manualInputRef.current?.focus();
      manualInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(t);
  }, [payload]);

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

  const numbers = useMemo(() => {
    if (mode === 'manual') {
      return manualValue
        .split(',')
        .map((x) => x.trim())
        .filter((x) => /^\d+$/.test(x));
    }
    const trimmed = countValue.trim();
    if (!/^\d+$/.test(trimmed)) return [];
    const count = Math.min(Number(trimmed), 50);
    if (count <= 0) return [];
    return Array.from({ length: count }, (_, idx) => String(idx + 1));
  }, [mode, manualValue, countValue]);

  const previewText = useMemo(() => {
    if (!payload || numbers.length === 0) return '';
    return buildCapturedOrderBlocks(payload.folderPath, payload.modTime, numbers);
  }, [payload, numbers]);

  if (!payload) return null;

  const canSubmit = previewText.length > 0 && inPrintFolderConfirmed && !isSubmitting;

  const handleSubmit = () => {
    if (!canSubmit) return;
    onConfirm(target, previewText);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-capture-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#181B23]">
          <div className="flex items-center gap-2 min-w-0">
            <FolderPlus
              className={`w-4 h-4 shrink-0 ${
                target === 'defects' ? 'text-[#F59E0B]' : 'text-[#06B6D4]'
              }`}
            />
            <h2
              id="quick-capture-title"
              className="text-[14px] font-semibold text-[#F4F4F5] truncate"
            >
              Додати в Obsidian ({target === 'defects' ? 'Брак' : 'Замовлення'})
            </h2>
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

        <div className="p-4 space-y-4">
          {/* Folder info */}
          <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] px-3 py-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#F4F4F5] truncate font-mono">
                {payload.folderName}
              </span>
              <span className="text-[11.5px] font-mono-tabular text-[#8E95A5] shrink-0">
                ({payload.modTime})
              </span>
            </div>
            <div
              title={payload.folderPath}
              className="text-[11.5px] font-mono text-[#6B7280] truncate"
            >
              {payload.folderPath}
            </div>
          </div>

          {/* Target switcher */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-[#D4D4D8]">
              Цільовий блок
            </span>
            <div
              role="group"
              aria-label="Цільовий блок"
              className="inline-flex items-center bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5"
            >
              <button
                type="button"
                onClick={() => setTarget('orders')}
                className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                  target === 'orders'
                    ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                Замовлення
              </button>
              <button
                type="button"
                onClick={() => setTarget('defects')}
                className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                  target === 'defects'
                    ? 'bg-[rgba(245,158,11,0.14)] text-[#FBBF24] border border-[rgba(245,158,11,0.4)]'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                Брак
              </button>
            </div>
          </div>

          {/* Mode: Manual vs Count */}
          <div className="space-y-3">
            <label className="block space-y-1.5 cursor-pointer">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="capture-mode"
                  checked={mode === 'manual'}
                  onChange={() => {
                    setMode('manual');
                    window.setTimeout(() => manualInputRef.current?.focus(), 10);
                  }}
                  className="accent-[#06B6D4]"
                />
                <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                  Ввести вручну (через кому)
                </span>
              </div>
              <input
                ref={manualInputRef}
                type="text"
                value={manualValue}
                onFocus={() => setMode('manual')}
                onChange={(e) => {
                  setMode('manual');
                  setManualValue(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canSubmit) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="1, 3, 5"
                className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 cursor-pointer">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="capture-mode"
                  checked={mode === 'count'}
                  onChange={() => {
                    setMode('count');
                    window.setTimeout(() => countInputRef.current?.focus(), 10);
                  }}
                  className="accent-[#06B6D4]"
                />
                <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                  Кількість до (макс. 50)
                </span>
              </div>
              <input
                ref={countInputRef}
                type="text"
                value={countValue}
                onFocus={() => setMode('count')}
                onChange={(e) => {
                  setMode('count');
                  setCountValue(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canSubmit) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="напр. 6"
                className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
              />
            </label>
          </div>

          {/* Live preview */}
          {previewText && (
            <div className="space-y-1">
              <span className="text-[11px] text-[#8E95A5]">
                Попередній перегляд ({numbers.length}):
              </span>
              <pre className="max-h-[110px] overflow-y-auto custom-scrollbar bg-[#050505] border border-[#181B23] rounded-[6px] px-2.5 py-2 text-[11px] font-mono text-[#8E95A5] whitespace-pre-wrap break-all">
                {previewText}
              </pre>
            </div>
          )}

          {/* Print folder confirmation */}
          <label className="flex items-center gap-2.5 px-3 py-2 rounded-[7px] bg-[#090A0D] border border-[#1E212B] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={inPrintFolderConfirmed}
              onChange={(e) => setInPrintFolderConfirmed(e.target.checked)}
              className="accent-[#06B6D4] w-4 h-4"
            />
            <span className="text-[12.5px] font-medium text-[#F4F4F5]">
              Контрольний постріл: файл у папці друку
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#181B23] bg-[#090A0D]">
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium border transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              target === 'defects'
                ? 'bg-[rgba(245,158,11,0.16)] border-[rgba(245,158,11,0.45)] text-[#FBBF24] hover:bg-[rgba(245,158,11,0.24)]'
                : 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {isSubmitting
                ? 'Запис...'
                : target === 'defects'
                  ? 'Додати в Брак'
                  : 'Додати в Замовлення'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

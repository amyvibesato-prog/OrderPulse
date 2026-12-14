import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FolderPlus, X } from 'lucide-react';
import type { CaptureTarget, QuickCapturePayload } from '../types/desktopBridge';
import {
  buildCapturedOrderBlocks,
  buildCapturedOrderEntries,
} from '../utils/dailyNoteWriter';

interface QuickCaptureModalProps {
  payload: QuickCapturePayload | null;
  isSubmitting: boolean;
  standalone?: boolean;
  promptAmountOnCapture?: boolean;
  onConfirm: (target: CaptureTarget, blockText: string) => void;
  onClose: () => void;
  onResizeWindow?: (height: number) => void;
}

type InputMode = 'manual' | 'count';
type CaptureStep = 'numbers' | 'amounts';

function parseOptionalAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100) / 100;
}

export function QuickCaptureModal({
  payload,
  isSubmitting,
  standalone = false,
  promptAmountOnCapture = true,
  onConfirm,
  onClose,
  onResizeWindow,
}: QuickCaptureModalProps) {
  const [target, setTarget] = useState<CaptureTarget>('orders');
  const [mode, setMode] = useState<InputMode>('manual');
  const [step, setStep] = useState<CaptureStep>('numbers');
  const [manualValue, setManualValue] = useState('1');
  const [countValue, setCountValue] = useState('');
  const [entryAmounts, setEntryAmounts] = useState<string[]>([]);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const countInputRef = useRef<HTMLInputElement | null>(null);
  const firstAmountInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyContentRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const onResizeWindowRef = useRef(onResizeWindow);
  onResizeWindowRef.current = onResizeWindow;

  useEffect(() => {
    if (!payload) return;
    setTarget(payload.target);
    setMode('manual');
    setStep('numbers');
    setManualValue('1');
    setCountValue('');
    setEntryAmounts([]);
    const t = window.setTimeout(() => {
      manualInputRef.current?.focus();
      manualInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(t);
  }, [payload]);

  useEffect(() => {
    if (step !== 'amounts') return;
    const t = window.setTimeout(() => {
      firstAmountInputRef.current?.focus();
      firstAmountInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (!payload) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (step === 'amounts') {
          setStep('numbers');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [payload, step, onClose]);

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

  const entryItems = useMemo(() => {
    if (!payload || numbers.length === 0) return [];
    return buildCapturedOrderEntries(payload.folderPath, payload.modTime, numbers);
  }, [payload, numbers]);

  const resolvedAmounts = useMemo<(number | null)[]>(() => {
    if (numbers.length === 0 || !promptAmountOnCapture) return [];
    return numbers.map((_, idx) => parseOptionalAmount(entryAmounts[idx] ?? ''));
  }, [numbers, promptAmountOnCapture, entryAmounts]);

  const previewText = useMemo(() => {
    if (!payload || numbers.length === 0) return '';
    return buildCapturedOrderBlocks(
      payload.folderPath,
      payload.modTime,
      numbers,
      resolvedAmounts
    );
  }, [payload, numbers, resolvedAmounts]);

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
  }, [standalone, payload, step, entryItems.length, Boolean(previewText)]);

  if (!payload) return null;

  const canProceedNumbers = numbers.length > 0 && !isSubmitting;
  const canSubmitFinal = previewText.length > 0 && !isSubmitting;
  const needsAmountStep = promptAmountOnCapture && step === 'numbers';

  const handleGoToAmounts = () => {
    if (!canProceedNumbers) return;
    setEntryAmounts((prev) => numbers.map((_, idx) => prev[idx] ?? ''));
    setStep('amounts');
  };

  const handlePrimaryAction = () => {
    if (needsAmountStep) {
      handleGoToAmounts();
      return;
    }
    if (!canSubmitFinal) return;
    onConfirm(target, previewText);
  };

  const card = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        standalone
          ? 'h-screen w-screen bg-[#0E1014] border border-[#1E212B] flex flex-col overflow-hidden'
          : 'w-full max-w-[520px] max-h-[85vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden'
      }
    >
      <div
        ref={headerRef}
        className={`flex items-center justify-between gap-3 px-4 py-3 border-b border-[#181B23] shrink-0 ${
          standalone ? 'app-region-drag select-none' : ''
        }`}
      >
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
            {step === 'amounts'
              ? `Суми по замовленнях (${target === 'defects' ? 'Брак' : 'Замовлення'})`
              : `Додати в Obsidian (${target === 'defects' ? 'Брак' : 'Замовлення'})`}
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
        {step === 'numbers' ? (
          <>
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
                <div className="flex items-center justify-between gap-2">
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
                    if (e.key === 'Enter' && canProceedNumbers) {
                      e.preventDefault();
                      handlePrimaryAction();
                    }
                  }}
                  placeholder="1, 3, 5"
                  className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block space-y-1.5 cursor-pointer">
                  <div className="flex items-center justify-between gap-2">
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
                      if (e.key === 'Enter' && canProceedNumbers) {
                        e.preventDefault();
                        handlePrimaryAction();
                      }
                    }}
                    placeholder="напр. 6"
                    className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                  />
                </label>
              </div>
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
          </>
        ) : (
          /* Step 2: Per-order amount entry for manual mode */
          <div className="space-y-3">
            <p className="text-[12px] text-[#8E95A5] leading-snug">
              Впишіть суму в гривнях (₴) для кожного замовлення або залиште поле порожнім:
            </p>

            <div className="space-y-2">
              {entryItems.map((item, idx) => (
                <div
                  key={`${item.number}-${idx}`}
                  className="flex items-center justify-between gap-2.5 bg-[#090A0D] border border-[#181B23] rounded-[7px] px-3 py-2"
                >
                  <span
                    title={item.headingTitle}
                    className="text-[12px] font-mono text-[#F4F4F5] truncate min-w-0 flex-1"
                  >
                    {item.headingTitle}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={idx === 0 ? firstAmountInputRef : undefined}
                      type="text"
                      inputMode="decimal"
                      value={entryAmounts[idx] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEntryAmounts((prev) => {
                          const next = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && canSubmitFinal) {
                          e.preventDefault();
                          onConfirm(target, previewText);
                        }
                      }}
                      placeholder="0"
                      className="w-[104px] bg-[#050505] border border-[#1E212B] focus:border-[#10B981] rounded-[6px] px-2.5 py-1 text-[12.5px] font-mono-tabular text-right text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                    />
                    <span className="text-[12px] font-medium text-[#10B981]">₴</span>
                  </div>
                </div>
              ))}
            </div>

            {previewText && (
              <div className="space-y-1">
                <span className="text-[11px] text-[#8E95A5]">
                  Буде записано:
                </span>
                <pre className="max-h-[100px] overflow-y-auto custom-scrollbar bg-[#050505] border border-[#181B23] rounded-[6px] px-2.5 py-2 text-[11px] font-mono text-[#8E95A5] whitespace-pre-wrap break-all">
                  {previewText}
                </pre>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <div
        ref={footerRef}
        className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[#181B23] bg-[#090A0D] shrink-0"
      >
        {step === 'amounts' ? (
          <button
            type="button"
            onClick={() => setStep('numbers')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#D4D4D8] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
          >
            Скасувати
          </button>
          <button
            type="button"
            disabled={needsAmountStep ? !canProceedNumbers : !canSubmitFinal}
            onClick={handlePrimaryAction}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium border transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              target === 'defects'
                ? 'bg-[rgba(245,158,11,0.16)] border-[rgba(245,158,11,0.45)] text-[#FBBF24] hover:bg-[rgba(245,158,11,0.24)]'
                : 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)]'
            }`}
          >
            {needsAmountStep ? (
              <>
                <span>Далі: суми</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isSubmitting
                    ? 'Запис...'
                    : target === 'defects'
                      ? 'Додати в Брак'
                      : 'Додати в Замовлення'}
                </span>
              </>
            )}
          </button>
        </div>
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
      aria-labelledby="quick-capture-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      {card}
    </div>
  );
}

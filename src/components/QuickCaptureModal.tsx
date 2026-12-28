import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FolderOpen,
  FolderPlus,
  RefreshCw,
  X,
} from 'lucide-react';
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
  promptCheckPathOnCapture?: boolean;
  onGetSelectedExplorerFolder?: () => Promise<string | null>;
  onConfirm: (target: CaptureTarget, blockText: string) => void;
  onClose: () => void;
  onResizeWindow?: (height: number) => void;
}

type InputMode = 'manual' | 'count';
type CaptureStep = 'numbers' | 'amounts' | 'check-path';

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
  promptCheckPathOnCapture = true,
  onGetSelectedExplorerFolder,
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
  const [checkPathValue, setCheckPathValue] = useState('');
  const [autoTrackExplorer, setAutoTrackExplorer] = useState(true);
  const [isPollingExplorer, setIsPollingExplorer] = useState(false);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const countInputRef = useRef<HTMLInputElement | null>(null);
  const firstAmountInputRef = useRef<HTMLInputElement | null>(null);
  const checkPathInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyContentRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const onResizeWindowRef = useRef(onResizeWindow);
  onResizeWindowRef.current = onResizeWindow;
  const explorerPollInFlightRef = useRef(false);

  useEffect(() => {
    if (!payload) return;
    setTarget(payload.target);
    setMode('manual');
    setStep('numbers');
    setManualValue('1');
    setCountValue('');
    setEntryAmounts([]);
    setCheckPathValue('');
    setAutoTrackExplorer(true);
    const t = window.setTimeout(() => {
      manualInputRef.current?.focus();
      manualInputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(t);
  }, [payload]);

  useEffect(() => {
    if (step === 'amounts') {
      const t = window.setTimeout(() => {
        firstAmountInputRef.current?.focus();
        firstAmountInputRef.current?.select();
      }, 30);
      return () => window.clearTimeout(t);
    }
    if (step === 'check-path') {
      const t = window.setTimeout(() => {
        checkPathInputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(t);
    }
  }, [step]);

  const pollExplorerFolder = useCallback(
    async (acceptSameAsMain: boolean) => {
      if (!onGetSelectedExplorerFolder || explorerPollInFlightRef.current) return;
      explorerPollInFlightRef.current = true;
      setIsPollingExplorer(true);
      try {
        const picked = await onGetSelectedExplorerFolder();
        if (!picked) return;
        const cleaned = picked.trim().replace(/[\\/]+$/, '');
        if (!cleaned) return;
        const mainCleaned = (payload?.folderPath ?? '').trim().replace(/[\\/]+$/, '');
        if (
          !acceptSameAsMain &&
          mainCleaned &&
          cleaned.toLowerCase() === mainCleaned.toLowerCase()
        ) {
          return;
        }
        setCheckPathValue(cleaned);
      } finally {
        explorerPollInFlightRef.current = false;
        setIsPollingExplorer(false);
      }
    },
    [onGetSelectedExplorerFolder, payload?.folderPath]
  );

  useEffect(() => {
    if (step !== 'check-path' || !autoTrackExplorer || !onGetSelectedExplorerFolder) {
      return;
    }
    void pollExplorerFolder(false);
    const intervalId = window.setInterval(() => {
      void pollExplorerFolder(false);
    }, 900);
    return () => window.clearInterval(intervalId);
  }, [step, autoTrackExplorer, onGetSelectedExplorerFolder, pollExplorerFolder]);

  useEffect(() => {
    if (!payload) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (step === 'check-path') {
          setStep(promptAmountOnCapture ? 'amounts' : 'numbers');
        } else if (step === 'amounts') {
          setStep('numbers');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [payload, step, promptAmountOnCapture, onClose]);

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

  const resolvedExtraPath = useMemo(() => {
    if (!promptCheckPathOnCapture) return null;
    const trimmed = checkPathValue.trim();
    return trimmed.length > 0 ? trimmed : null;
  }, [promptCheckPathOnCapture, checkPathValue]);

  const previewText = useMemo(() => {
    if (!payload || numbers.length === 0) return '';
    return buildCapturedOrderBlocks(
      payload.folderPath,
      payload.modTime,
      numbers,
      resolvedAmounts,
      resolvedExtraPath
    );
  }, [payload, numbers, resolvedAmounts, resolvedExtraPath]);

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
  const nextStepFromCurrent: CaptureStep | null =
    step === 'numbers'
      ? promptAmountOnCapture
        ? 'amounts'
        : promptCheckPathOnCapture
          ? 'check-path'
          : null
      : step === 'amounts'
        ? promptCheckPathOnCapture
          ? 'check-path'
          : null
        : null;

  const handleGoToAmounts = () => {
    if (!canProceedNumbers) return;
    setEntryAmounts((prev) => numbers.map((_, idx) => prev[idx] ?? ''));
    setStep('amounts');
  };

  const handleGoToCheckPath = () => {
    if (!canProceedNumbers) return;
    setAutoTrackExplorer(true);
    setStep('check-path');
  };

  const handleSkipCheckPathAndSubmit = () => {
    if (!payload || numbers.length === 0 || isSubmitting) return;
    const blockWithoutExtra = buildCapturedOrderBlocks(
      payload.folderPath,
      payload.modTime,
      numbers,
      resolvedAmounts,
      null
    );
    if (!blockWithoutExtra) return;
    onConfirm(target, blockWithoutExtra);
  };

  const handlePrimaryAction = () => {
    if (nextStepFromCurrent === 'amounts') {
      handleGoToAmounts();
      return;
    }
    if (nextStepFromCurrent === 'check-path') {
      handleGoToCheckPath();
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
            {step === 'check-path'
              ? `Шлях перевірки (${target === 'defects' ? 'Брак' : 'Замовлення'})`
              : step === 'amounts'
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
        ) : step === 'amounts' ? (
          /* Step 2: Per-order amount entry */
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
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handlePrimaryAction();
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
        ) : (
          /* Step 3: Verification / Check Path with live Explorer selection */
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12px] text-[#8E95A5] leading-snug">
                Виділіть папку перевірки у Провіднику Windows — шлях підхопиться автоматично. Зафіксуйте кнопкою нижче або пропустіть:
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="capture-check-path-input"
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#D4D4D8]"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Шлях перевірки (Дод. шлях)</span>
                </label>
                {onGetSelectedExplorerFolder && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8E95A5]">
                    {autoTrackExplorer ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-pulse" />
                        <span>Автопідхоплення</span>
                      </>
                    ) : (
                      <span>Ручний ввід</span>
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  id="capture-check-path-input"
                  ref={checkPathInputRef}
                  type="text"
                  value={checkPathValue}
                  onChange={(e) => {
                    setAutoTrackExplorer(false);
                    setCheckPathValue(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canSubmitFinal) {
                      e.preventDefault();
                      handlePrimaryAction();
                    }
                  }}
                  placeholder="Очікую виділену папку у Провіднику або введіть шлях..."
                  className="flex-1 min-w-0 bg-[#050505] border border-[#1E212B] focus:border-[#A78BFA] rounded-[7px] px-3 py-1.5 text-[12px] font-mono text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                />
                {onGetSelectedExplorerFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoTrackExplorer(true);
                      void pollExplorerFolder(true);
                    }}
                    title="Підхопити виділену папку з Провідника зараз"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium bg-[#090A0D] border border-[#1E212B] text-[#C4B5FD] hover:border-[#A78BFA]/50 hover:bg-[#A78BFA]/10 transition-colors shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isPollingExplorer ? 'animate-spin' : ''}`}
                    />
                    <span>Підхопити</span>
                  </button>
                )}
              </div>
            </div>

            {previewText && (
              <div className="space-y-1">
                <span className="text-[11px] text-[#8E95A5]">
                  Буде записано ({numbers.length}):
                </span>
                <pre className="max-h-[110px] overflow-y-auto custom-scrollbar bg-[#050505] border border-[#181B23] rounded-[6px] px-2.5 py-2 text-[11px] font-mono text-[#8E95A5] whitespace-pre-wrap break-all">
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
        {step !== 'numbers' ? (
          <button
            type="button"
            onClick={() =>
              setStep(
                step === 'check-path' && promptAmountOnCapture
                  ? 'amounts'
                  : 'numbers'
              )
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#D4D4D8] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          {step === 'check-path' ? (
            <button
              type="button"
              disabled={!canProceedNumbers}
              onClick={handleSkipCheckPathAndSubmit}
              className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors disabled:opacity-40"
            >
              Пропустити
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
            >
              Скасувати
            </button>
          )}
          <button
            type="button"
            disabled={nextStepFromCurrent !== null ? !canProceedNumbers : !canSubmitFinal}
            onClick={handlePrimaryAction}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium border transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              step === 'check-path'
                ? 'bg-[rgba(167,139,250,0.16)] border-[rgba(167,139,250,0.45)] text-[#F4F4F5] hover:bg-[rgba(167,139,250,0.26)]'
                : target === 'defects'
                  ? 'bg-[rgba(245,158,11,0.16)] border-[rgba(245,158,11,0.45)] text-[#FBBF24] hover:bg-[rgba(245,158,11,0.24)]'
                  : 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)]'
            }`}
          >
            {nextStepFromCurrent === 'amounts' ? (
              <>
                <span>Далі: суми</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            ) : nextStepFromCurrent === 'check-path' ? (
              <>
                <span>Далі: перевірка</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isSubmitting
                    ? 'Запис...'
                    : step === 'check-path'
                      ? 'Підтвердити і додати'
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

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TimerOrderPrefill } from '../types/desktopBridge';
import type { OrderEntry, OrderTimer } from '../types/orders';
import { formatOrderCode } from '../utils/ordersParser';
import {
  formatTimerDuration,
  getTimerRemainingMs,
  loadTimersMuted,
  saveTimersMuted,
} from '../utils/timersStore';

interface TimersViewProps {
  timers: OrderTimer[];
  now: number;
  alwaysOnTop: boolean;
  standalone?: boolean;
  prefillOrder?: TimerOrderPrefill | null;
  recentOrders?: OrderEntry[];
  onClearPrefillOrder?: () => void;
  onToggleAlwaysOnTop?: () => void;
  onCompactModeChange?: (compact: boolean, height?: number) => void;
  onCreateTimer: (
    durationMs: number,
    label: string,
    order?: TimerOrderPrefill | null
  ) => void;
  onPauseTimer: (id: string) => void;
  onResumeTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onAddTime: (id: string, addMs: number) => void;
  onDeleteTimer: (id: string) => void;
  onClose: () => void;
}

const PRESET_MINUTES = [5, 10, 15, 30, 45, 60, 120];

function formatPresetLabel(mins: number): string {
  if (mins >= 60) {
    const h = mins / 60;
    return `${h} год`;
  }
  return `${mins} хв`;
}

export function TimersView({
  timers,
  now,
  alwaysOnTop,
  standalone = false,
  prefillOrder,
  recentOrders = [],
  onClearPrefillOrder,
  onToggleAlwaysOnTop,
  onCompactModeChange,
  onCreateTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onAddTime,
  onDeleteTimer,
  onClose,
}: TimersViewProps) {
  const [attachedOrder, setAttachedOrder] = useState<TimerOrderPrefill | null>(
    prefillOrder ?? null
  );
  const [customMinutes, setCustomMinutes] = useState('15');
  const [labelInput, setLabelInput] = useState('');
  const [isOrderPickerOpen, setIsOrderPickerOpen] = useState(false);
  const [orderQuery, setOrderQuery] = useState('');
  const [isMuted, setIsMuted] = useState(() => loadTimersMuted());
  const [isCompact, setIsCompact] = useState(false);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const compactHeaderRef = useRef<HTMLDivElement | null>(null);
  const compactBodyRef = useRef<HTMLDivElement | null>(null);
  const onCompactModeChangeRef = useRef(onCompactModeChange);
  onCompactModeChangeRef.current = onCompactModeChange;

  useEffect(() => {
    if (prefillOrder) {
      setAttachedOrder(prefillOrder);
      setIsOrderPickerOpen(false);
      setIsCompact(false);
      window.setTimeout(() => {
        customInputRef.current?.focus();
        customInputRef.current?.select();
      }, 40);
    }
  }, [prefillOrder]);

  useEffect(() => {
    if (!standalone) return;
    if (!isCompact) {
      onCompactModeChangeRef.current?.(false);
      return;
    }
    const headerEl = compactHeaderRef.current;
    const bodyEl = compactBodyRef.current;
    if (!headerEl || !bodyEl) return;

    let rafId = 0;
    const syncCompactHeight = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const total =
          Math.ceil(headerEl.getBoundingClientRect().height) +
          Math.ceil(bodyEl.getBoundingClientRect().height) +
          2;
        onCompactModeChangeRef.current?.(true, total);
      });
    };

    syncCompactHeight();
    if (typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(syncCompactHeight);
    observer.observe(headerEl);
    observer.observe(bodyEl);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [standalone, isCompact, timers.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (isOrderPickerOpen) {
          e.preventDefault();
          setIsOrderPickerOpen(false);
          return;
        }
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOrderPickerOpen, onClose]);

  const filteredRecentOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    const list = recentOrders.slice(0, 60);
    if (!q) return list.slice(0, 15);
    return list
      .filter((o) => {
        const code = formatOrderCode(o).toLowerCase();
        return (
          code.includes(q) ||
          o.client.toLowerCase().includes(q) ||
          o.rawTitle.toLowerCase().includes(q)
        );
      })
      .slice(0, 15);
  }, [recentOrders, orderQuery]);

  const runningCount = timers.filter((t) => t.status === 'running').length;
  const completedCount = timers.filter((t) => t.status === 'completed').length;

  const compactTimers = useMemo(() => {
    const active = timers.filter(
      (t) => t.status === 'running' || t.status === 'completed'
    );
    return active.length > 0 ? active : timers.slice(0, 4);
  }, [timers]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    saveTimersMuted(next);
  };

  const handleStartCustom = () => {
    const cleaned = customMinutes.trim().replace(',', '.');
    const mins = Number(cleaned);
    if (!Number.isFinite(mins) || mins <= 0) return;
    const durationMs = Math.round(mins * 60 * 1000);
    onCreateTimer(durationMs, labelInput.trim(), attachedOrder);
    setLabelInput('');
    setAttachedOrder(null);
    onClearPrefillOrder?.();
  };

  const handleStartPreset = (mins: number) => {
    onCreateTimer(mins * 60 * 1000, labelInput.trim(), attachedOrder);
    setLabelInput('');
    setAttachedOrder(null);
    onClearPrefillOrder?.();
  };

  const card = isCompact ? (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        standalone
          ? 'h-screen w-screen bg-[#0E1014] border border-[#1E212B] flex flex-col overflow-hidden text-[#F4F4F5]'
          : 'w-[290px] bg-[#0E1014] border border-[#1E212B] rounded-[9px] shadow-2xl flex flex-col overflow-hidden text-[#F4F4F5]'
      }
    >
      <div
        ref={compactHeaderRef}
        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#181B23] bg-[#090A0D] shrink-0 ${
          standalone ? 'app-region-drag select-none' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Timer className="w-3.5 h-3.5 text-[#06B6D4] shrink-0" />
          <span className="text-[11.5px] font-semibold text-[#F4F4F5] truncate">
            Таймери
          </span>
          {runningCount > 0 && (
            <span className="px-1 rounded bg-[rgba(6,182,212,0.14)] text-[10px] font-mono-tabular text-[#06B6D4]">
              {runningCount}
            </span>
          )}
        </div>
        <div className="app-region-no-drag flex items-center gap-0.5 shrink-0">
          {onToggleAlwaysOnTop && (
            <button
              type="button"
              onClick={onToggleAlwaysOnTop}
              title={alwaysOnTop ? 'Відкріпити' : 'Поверх вікон'}
              className={`p-1 rounded-[5px] transition-colors ${
                alwaysOnTop
                  ? 'text-[#06B6D4] bg-[rgba(6,182,212,0.14)]'
                  : 'text-[#6B7280] hover:text-[#F4F4F5]'
              }`}
            >
              {alwaysOnTop ? (
                <Pin className="w-3 h-3" />
              ) : (
                <PinOff className="w-3 h-3" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsCompact(false)}
            title="Повний вигляд"
            aria-label="Повний вигляд"
            className="p-1 rounded-[5px] text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="p-1 rounded-[5px] text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <div ref={compactBodyRef} className="p-2 space-y-1.5">
          {compactTimers.length === 0 ? (
            <div className="py-2 text-center text-[11px] text-[#6B7280]">
              Немає активних таймерів
            </div>
          ) : (
            compactTimers.map((timer) => {
              const remainingMs = getTimerRemainingMs(timer, now);
              const isCompleted = timer.status === 'completed' || remainingMs <= 0;
              const isRunning = timer.status === 'running' && !isCompleted;
              const titleLabel = timer.order
                ? `${timer.order.orderCode}${timer.order.client ? ` · ${timer.order.client}` : ''}`
                : timer.label || 'Таймер';

              return (
                <div
                  key={timer.id}
                  className={`flex items-center justify-between gap-2 rounded-[6px] border px-2 py-1.5 ${
                    isCompleted
                      ? 'bg-[rgba(245,158,11,0.1)] border-[rgba(245,158,11,0.45)]'
                      : 'bg-[#090A0D] border-[#181B23]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      title={titleLabel}
                      className="text-[11px] font-medium text-[#D4D4D8] truncate"
                    >
                      {titleLabel}
                    </div>
                  </div>
                  <div
                    className={`font-mono-tabular text-[14px] font-semibold shrink-0 ${
                      isCompleted
                        ? 'text-[#FBBF24]'
                        : isRunning
                          ? 'text-[#06B6D4]'
                          : 'text-[#8E95A5]'
                    }`}
                  >
                    {isCompleted ? '00:00' : formatTimerDuration(remainingMs)}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {!isCompleted ? (
                      <button
                        type="button"
                        onClick={() =>
                          isRunning
                            ? onPauseTimer(timer.id)
                            : onResumeTimer(timer.id)
                        }
                        title={isRunning ? 'Пауза' : 'Далі'}
                        className="p-1 rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820]"
                      >
                        {isRunning ? (
                          <Pause className="w-3 h-3 text-[#F59E0B]" />
                        ) : (
                          <Play className="w-3 h-3 text-[#10B981]" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onResetTimer(timer.id)}
                        title="Повторити"
                        className="p-1 rounded text-[#FBBF24] hover:bg-[#F59E0B]/15"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTimer(timer.id)}
                      title="Видалити"
                      className="p-1 rounded text-[#6B7280] hover:text-[#F87171]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  ) : (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        standalone
          ? 'h-screen w-screen bg-[#0E1014] border border-[#1E212B] flex flex-col overflow-hidden text-[#F4F4F5]'
          : 'w-full max-w-[440px] max-h-[85vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden text-[#F4F4F5]'
      }
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#181B23] bg-[#090A0D] shrink-0 ${
          standalone ? 'app-region-drag select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="w-4 h-4 text-[#06B6D4] shrink-0" />
          <h2 className="text-[13.5px] font-semibold text-[#F4F4F5] truncate">
            Таймери
          </h2>
          {runningCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[10.5px] font-mono-tabular text-[#06B6D4] shrink-0">
              {runningCount}
            </span>
          )}
          {completedCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[rgba(245,158,11,0.15)] border border-[rgba(245,158,11,0.4)] text-[10.5px] font-mono-tabular text-[#FBBF24] shrink-0">
              {completedCount} готово
            </span>
          )}
        </div>

        <div className="app-region-no-drag flex items-center gap-1 shrink-0">
          {onToggleAlwaysOnTop && (
            <button
              type="button"
              onClick={onToggleAlwaysOnTop}
              title={
                alwaysOnTop
                  ? 'Відкріпити (звичайне вікно)'
                  : 'Закріпити поверх усіх вікон'
              }
              aria-pressed={alwaysOnTop}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border transition-colors ${
                alwaysOnTop
                  ? 'bg-[rgba(6,182,212,0.16)] border-[rgba(6,182,212,0.45)] text-[#06B6D4]'
                  : 'bg-[#0E1014] border-[#1E212B] text-[#8E95A5] hover:text-[#F4F4F5]'
              }`}
            >
              {alwaysOnTop ? (
                <Pin className="w-3 h-3 shrink-0" />
              ) : (
                <PinOff className="w-3 h-3 shrink-0" />
              )}
              <span>Поверх вікон</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsCompact(true)}
            title="Компактний режим"
            aria-label="Компактний режим"
            className="p-1.5 rounded-[6px] text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5 text-[#06B6D4]" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            title={isMuted ? 'Увімкнути звук' : 'Вимкнути звук'}
            aria-label={isMuted ? 'Увімкнути звук' : 'Вимкнути звук'}
            className="p-1.5 rounded-[6px] text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#6B7280]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#06B6D4]" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="p-1.5 rounded-[6px] text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 space-y-3.5">
        {/* Create Timer Box */}
        <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] p-3 space-y-2.5">
          {/* Attached order badge or picker */}
          {attachedOrder ? (
            <div className="flex items-center justify-between gap-2 bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.3)] rounded-[6px] px-2.5 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-3.5 h-3.5 text-[#06B6D4] shrink-0" />
                <span className="font-mono-tabular text-[11.5px] font-semibold text-[#F4F4F5] shrink-0">
                  {attachedOrder.orderCode}
                </span>
                {attachedOrder.client && (
                  <span className="text-[12px] text-[#D4D4D8] truncate">
                    {attachedOrder.client}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setAttachedOrder(null);
                  onClearPrefillOrder?.();
                }}
                title="Відкріпити замовлення"
                className="p-0.5 rounded text-[#8E95A5] hover:text-[#F4F4F5]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            recentOrders.length > 0 && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setIsOrderPickerOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8E95A5] hover:text-[#06B6D4] transition-colors"
                >
                  <Link2 className="w-3 h-3" />
                  <span>Прив&apos;язати до замовлення</span>
                </button>

                {isOrderPickerOpen && (
                  <div className="bg-[#050505] border border-[#1E212B] rounded-[7px] p-2 space-y-1.5">
                    <input
                      type="text"
                      value={orderQuery}
                      onChange={(e) => setOrderQuery(e.target.value)}
                      placeholder="Пошук номера або клієнта..."
                      className="w-full bg-[#0E1014] border border-[#1E212B] focus:border-[#06B6D4] rounded-[5px] px-2.5 py-1 text-[11.5px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
                    />
                    <div className="max-h-[120px] overflow-y-auto custom-scrollbar divide-y divide-[#151820]">
                      {filteredRecentOrders.length === 0 ? (
                        <div className="py-2 text-center text-[11px] text-[#6B7280]">
                          Немає збігів
                        </div>
                      ) : (
                        filteredRecentOrders.map((o) => {
                          const code = formatOrderCode(o);
                          return (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                setAttachedOrder({
                                  orderId: o.id,
                                  orderCode: code,
                                  client: o.client,
                                  date: o.date,
                                  rawTitle: o.rawTitle,
                                });
                                setIsOrderPickerOpen(false);
                                setOrderQuery('');
                              }}
                              className="w-full flex items-center gap-2 py-1.5 px-1.5 text-left hover:bg-[#151820] rounded-[4px] transition-colors"
                            >
                              <span className="font-mono-tabular text-[11px] text-[#06B6D4] shrink-0">
                                {code}
                              </span>
                              <span className="text-[11.5px] text-[#D4D4D8] truncate flex-1">
                                {o.client || o.rawTitle}
                              </span>
                              <span className="text-[10.5px] font-mono-tabular text-[#6B7280] shrink-0">
                                {o.date.slice(5)}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* Presets */}
          <div className="flex flex-wrap gap-1.5">
            {PRESET_MINUTES.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => handleStartPreset(mins)}
                className="px-2 py-1 rounded-[5px] text-[11.5px] font-mono-tabular font-medium bg-[#0E1014] border border-[#1E212B] text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#06B6D4]/50 hover:bg-[rgba(6,182,212,0.1)] transition-colors"
              >
                {formatPresetLabel(mins)}
              </button>
            ))}
          </div>

          {/* Custom time + label */}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleStartCustom();
                }
              }}
              placeholder={
                attachedOrder ? 'Коментар (необов’язково)' : 'Назва таймера...'
              }
              className="flex-1 min-w-0 bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[6px] px-2.5 py-1.5 text-[12px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
            />
            <div className="flex items-center gap-1 shrink-0">
              <input
                ref={customInputRef}
                type="text"
                inputMode="decimal"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleStartCustom();
                  }
                }}
                aria-label="Хвилини"
                className="w-[54px] bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[6px] px-2 py-1.5 text-[12px] font-mono-tabular text-center text-[#F4F4F5] focus:outline-none"
              />
              <span className="text-[11px] text-[#6B7280]">хв</span>
            </div>
            <button
              type="button"
              onClick={handleStartCustom}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-[12px] font-medium bg-[rgba(6,182,212,0.16)] border border-[rgba(6,182,212,0.45)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.25)] transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>Старт</span>
            </button>
          </div>
        </div>

        {/* Active & Completed Timers List */}
        {timers.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <Timer className="w-7 h-7 text-[#262B38] mx-auto" />
            <p className="text-[12.5px] text-[#8E95A5]">
              Немає активних таймерів
            </p>
            <p className="text-[11px] text-[#6B7280]">
              Оберіть пресет вище або натисніть ПКМ по замовленню у списку.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {timers.map((timer) => {
              const remainingMs = getTimerRemainingMs(timer, now);
              const isCompleted = timer.status === 'completed' || remainingMs <= 0;
              const isRunning = timer.status === 'running' && !isCompleted;
              const progressPct =
                timer.durationMs > 0
                  ? Math.max(
                      0,
                      Math.min(100, (remainingMs / timer.durationMs) * 100)
                    )
                  : 0;

              return (
                <div
                  key={timer.id}
                  className={`rounded-[8px] border p-3 space-y-2 transition-colors ${
                    isCompleted
                      ? 'bg-[rgba(245,158,11,0.08)] border-[rgba(245,158,11,0.45)]'
                      : isRunning
                        ? 'bg-[#090A0D] border-[#1E212B]'
                        : 'bg-[#090A0D]/70 border-[#181B23]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      {timer.order && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tabular text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.28)] text-[#06B6D4]">
                            {timer.order.orderCode}
                          </span>
                          {timer.order.client && (
                            <span className="text-[12px] font-medium text-[#E4E4E7] truncate max-w-[180px]">
                              {timer.order.client}
                            </span>
                          )}
                        </div>
                      )}
                      {(timer.label || !timer.order) && (
                        <div className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                          {timer.label || 'Таймер'}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono-tabular text-[20px] leading-none font-semibold ${
                          isCompleted
                            ? 'text-[#FBBF24]'
                            : isRunning
                              ? 'text-[#F4F4F5]'
                              : 'text-[#8E95A5]'
                        }`}
                      >
                        {isCompleted ? '00:00' : formatTimerDuration(remainingMs)}
                      </div>
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#FBBF24] mt-0.5">
                          <Check className="w-3 h-3" />
                          Час вийшов
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1 w-full bg-[#151820] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isCompleted
                          ? 'bg-[#F59E0B] w-full'
                          : isRunning
                            ? 'bg-[#06B6D4]'
                            : 'bg-[#4B5563]'
                      }`}
                      style={isCompleted ? undefined : { width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Controls */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() =>
                            isRunning
                              ? onPauseTimer(timer.id)
                              : onResumeTimer(timer.id)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-medium bg-[#0E1014] border border-[#1E212B] text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#2C3140] transition-colors"
                        >
                          {isRunning ? (
                            <>
                              <Pause className="w-3 h-3 text-[#F59E0B]" />
                              <span>Пауза</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 text-[#10B981]" />
                              <span>Далі</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onAddTime(timer.id, 5 * 60 * 1000)}
                        className="px-2 py-1 rounded-[5px] text-[11px] font-mono-tabular bg-[#0E1014] border border-[#1E212B] text-[#8E95A5] hover:text-[#F4F4F5] transition-colors"
                      >
                        +5 хв
                      </button>

                      <button
                        type="button"
                        onClick={() => onResetTimer(timer.id)}
                        title="Скинути і перезапустити"
                        className="p-1 rounded-[5px] bg-[#0E1014] border border-[#1E212B] text-[#8E95A5] hover:text-[#F4F4F5] transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteTimer(timer.id)}
                      title="Видалити таймер"
                      className="p-1 rounded-[5px] text-[#6B7280] hover:text-[#F87171] hover:bg-[#EF4444]/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      {card}
    </div>
  );
}

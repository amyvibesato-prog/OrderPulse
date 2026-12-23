import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { TimerOrderPrefill } from '../types/desktopBridge';
import type { OrderEntry, OrderStopwatch } from '../types/orders';
import { formatOrderCode } from '../utils/ordersParser';
import {
  formatStopwatchDuration,
  getStopwatchElapsedMs,
} from '../utils/stopwatchesStore';

interface StopwatchesViewProps {
  stopwatches: OrderStopwatch[];
  now: number;
  alwaysOnTop: boolean;
  standalone?: boolean;
  prefillOrder?: TimerOrderPrefill | null;
  recentOrders?: OrderEntry[];
  onClearPrefillOrder?: () => void;
  onToggleAlwaysOnTop?: () => void;
  onCompactModeChange?: (compact: boolean, height?: number) => void;
  onStartStopwatch: (label: string, order?: TimerOrderPrefill | null) => void;
  onPauseStopwatch: (id: string) => void;
  onResumeStopwatch: (id: string) => void;
  onCompleteStopwatch: (id: string) => void;
  onResetStopwatch: (id: string) => void;
  onDeleteStopwatch: (id: string) => void;
  onClose: () => void;
}

export function StopwatchesView({
  stopwatches,
  now,
  alwaysOnTop,
  standalone = false,
  prefillOrder,
  recentOrders = [],
  onClearPrefillOrder,
  onToggleAlwaysOnTop,
  onCompactModeChange,
  onStartStopwatch,
  onPauseStopwatch,
  onResumeStopwatch,
  onCompleteStopwatch,
  onResetStopwatch,
  onDeleteStopwatch,
  onClose,
}: StopwatchesViewProps) {
  const [attachedOrder, setAttachedOrder] = useState<TimerOrderPrefill | null>(
    prefillOrder ?? null
  );
  const [labelInput, setLabelInput] = useState('');
  const [isOrderPickerOpen, setIsOrderPickerOpen] = useState(false);
  const [orderQuery, setOrderQuery] = useState('');
  const [isCompact, setIsCompact] = useState(false);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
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
        labelInputRef.current?.focus();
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
  }, [standalone, isCompact, stopwatches.length]);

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

  const runningCount = stopwatches.filter((s) => s.status === 'running').length;

  const compactStopwatches = useMemo(() => {
    const active = stopwatches.filter((s) => s.status === 'running');
    return active.length > 0 ? active : stopwatches.slice(0, 4);
  }, [stopwatches]);

  const handleStartNew = () => {
    onStartStopwatch(labelInput.trim(), attachedOrder);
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
          <Clock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span className="text-[11.5px] font-semibold text-[#F4F4F5] truncate">
            Секундоміри
          </span>
          {runningCount > 0 && (
            <span className="px-1 rounded bg-[rgba(16,185,129,0.14)] text-[10px] font-mono-tabular text-[#10B981]">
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
                  ? 'text-[#10B981] bg-[rgba(16,185,129,0.14)]'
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
          {compactStopwatches.length === 0 ? (
            <div className="py-2 text-center text-[11px] text-[#6B7280]">
              Немає активних секундомірів
            </div>
          ) : (
            compactStopwatches.map((sw) => {
              const elapsedMs = getStopwatchElapsedMs(sw, now);
              const isRunning = sw.status === 'running';
              const isCompleted = sw.status === 'completed';
              const titleLabel = sw.order
                ? `${sw.order.orderCode}${sw.order.client ? ` · ${sw.order.client}` : ''}`
                : sw.label || 'Секундомір';

              return (
                <div
                  key={sw.id}
                  className={`flex items-center justify-between gap-2 rounded-[6px] border px-2 py-1.5 ${
                    isRunning
                      ? 'bg-[#090A0D] border-[#10B981]/35'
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
                      isRunning
                        ? 'text-[#10B981]'
                        : isCompleted
                          ? 'text-[#F4F4F5]'
                          : 'text-[#8E95A5]'
                    }`}
                  >
                    {formatStopwatchDuration(elapsedMs)}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        isRunning
                          ? onPauseStopwatch(sw.id)
                          : onResumeStopwatch(sw.id)
                      }
                      title={isRunning ? 'Пауза' : 'Продовжити'}
                      className="p-1 rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820]"
                    >
                      {isRunning ? (
                        <Pause className="w-3 h-3 text-[#F59E0B]" />
                      ) : (
                        <Play className="w-3 h-3 text-[#10B981]" />
                      )}
                    </button>
                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => onCompleteStopwatch(sw.id)}
                        title="Завершити"
                        className="p-1 rounded text-[#10B981] hover:bg-[#10B981]/15"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteStopwatch(sw.id)}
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
          <Clock className="w-4 h-4 text-[#10B981] shrink-0" />
          <h2 className="text-[13.5px] font-semibold text-[#F4F4F5] truncate">
            Секундоміри
          </h2>
          {runningCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[rgba(16,185,129,0.14)] border border-[rgba(16,185,129,0.35)] text-[10.5px] font-mono-tabular text-[#10B981] shrink-0">
              {runningCount}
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
                  ? 'bg-[rgba(16,185,129,0.16)] border-[rgba(16,185,129,0.45)] text-[#10B981]'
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
            <Minimize2 className="w-3.5 h-3.5 text-[#10B981]" />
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
        {/* Create & Start Stopwatch */}
        <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] p-3 space-y-2.5">
          {attachedOrder ? (
            <div className="flex items-center justify-between gap-2 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.3)] rounded-[6px] px-2.5 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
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
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8E95A5] hover:text-[#10B981] transition-colors"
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
                      className="w-full bg-[#0E1014] border border-[#1E212B] focus:border-[#10B981] rounded-[5px] px-2.5 py-1 text-[11.5px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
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
                              <span className="font-mono-tabular text-[11px] text-[#10B981] shrink-0">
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

          <div className="flex items-center gap-1.5">
            <input
              ref={labelInputRef}
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleStartNew();
                }
              }}
              placeholder={
                attachedOrder
                  ? 'Коментар (необов’язково)'
                  : 'Назва секундоміра (необов’язково)...'
              }
              className="flex-1 min-w-0 bg-[#050505] border border-[#1E212B] focus:border-[#10B981] rounded-[6px] px-2.5 py-1.5 text-[12px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleStartNew}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-medium bg-[rgba(16,185,129,0.16)] border border-[rgba(16,185,129,0.45)] text-[#F4F4F5] hover:bg-[rgba(16,185,129,0.25)] transition-colors shrink-0"
            >
              <Play className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Старт</span>
            </button>
          </div>
        </div>

        {/* Stopwatches List */}
        {stopwatches.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <Clock className="w-7 h-7 text-[#262B38] mx-auto" />
            <p className="text-[12.5px] text-[#8E95A5]">
              Немає запущених секундомірів
            </p>
            <p className="text-[11px] text-[#6B7280]">
              Натисніть «Старт» вище або ПКМ по замовленню у списку.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {stopwatches.map((sw) => {
              const elapsedMs = getStopwatchElapsedMs(sw, now);
              const isRunning = sw.status === 'running';
              const isCompleted = sw.status === 'completed';

              return (
                <div
                  key={sw.id}
                  className={`rounded-[8px] border p-3 space-y-2 transition-colors ${
                    isRunning
                      ? 'bg-[#090A0D] border-[#10B981]/40'
                      : isCompleted
                        ? 'bg-[#090A0D]/80 border-[#1E212B]'
                        : 'bg-[#090A0D]/70 border-[#181B23]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      {sw.order && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tabular text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.28)] text-[#10B981]">
                            {sw.order.orderCode}
                          </span>
                          {sw.order.client && (
                            <span className="text-[12px] font-medium text-[#E4E4E7] truncate max-w-[180px]">
                              {sw.order.client}
                            </span>
                          )}
                        </div>
                      )}
                      {(sw.label || !sw.order) && (
                        <div className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                          {sw.label || 'Секундомір'}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono-tabular text-[20px] leading-none font-semibold ${
                          isRunning
                            ? 'text-[#10B981]'
                            : isCompleted
                              ? 'text-[#F4F4F5]'
                              : 'text-[#8E95A5]'
                        }`}
                      >
                        {formatStopwatchDuration(elapsedMs)}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium mt-0.5 ${
                          isRunning
                            ? 'text-[#10B981]'
                            : isCompleted
                              ? 'text-[#D4D4D8]'
                              : 'text-[#6B7280]'
                        }`}
                      >
                        {isCompleted && <CheckCircle2 className="w-3 h-3 text-[#10B981]" />}
                        {isRunning ? 'Йде відлік' : isCompleted ? 'Завершено' : 'Пауза'}
                      </span>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          isRunning
                            ? onPauseStopwatch(sw.id)
                            : onResumeStopwatch(sw.id)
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
                            <span>Продовжити</span>
                          </>
                        )}
                      </button>

                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() => onCompleteStopwatch(sw.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-medium bg-[rgba(16,185,129,0.12)] border border-[rgba(16,185,129,0.35)] text-[#10B981] hover:bg-[rgba(16,185,129,0.2)] transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Завершити</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onResetStopwatch(sw.id)}
                        title="Скинути на 00:00"
                        className="p-1 rounded-[5px] bg-[#0E1014] border border-[#1E212B] text-[#8E95A5] hover:text-[#F4F4F5] transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteStopwatch(sw.id)}
                      title="Видалити секундомір"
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

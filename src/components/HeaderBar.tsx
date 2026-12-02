import { useEffect, useState } from 'react';
import { Folder, RefreshCw, X } from 'lucide-react';
import type { CountMode, ParseWarning, PeriodWindow } from '../types/orders';
import { formatPluralUk } from '../utils/ordersParser';

interface HeaderBarProps {
  sourceLabel: string;
  totalDaysCount: number;
  lastUpdatedLabel: string;
  period: PeriodWindow;
  countMode: CountMode;
  warnings: ParseWarning[];
  isLoading: boolean;
  onPickFolder: () => void;
  onRefresh: () => void;
  onPeriodChange: (period: PeriodWindow) => void;
  onCountModeChange: (mode: CountMode) => void;
}

const PERIOD_OPTIONS: { value: PeriodWindow; label: string }[] = [
  { value: 'day', label: 'День' },
  { value: 'week', label: 'Тиждень' },
  { value: 'month', label: 'Місяць' },
  { value: 'quarter', label: '3 міс' },
  { value: 'halfYear', label: 'Пів року' },
  { value: 'year', label: 'Рік' },
];

export function HeaderBar({
  sourceLabel,
  totalDaysCount,
  lastUpdatedLabel,
  period,
  countMode,
  warnings,
  isLoading,
  onPickFolder,
  onRefresh,
  onPeriodChange,
  onCountModeChange,
}: HeaderBarProps) {
  const [isWarningsOpen, setIsWarningsOpen] = useState(false);
  const warningsCount = warnings.length;

  useEffect(() => {
    if (warningsCount === 0 && isWarningsOpen) {
      setIsWarningsOpen(false);
    }
  }, [warningsCount, isWarningsOpen]);

  useEffect(() => {
    if (!isWarningsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setIsWarningsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWarningsOpen]);

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={onPickFolder}
              title="Обрати папку Замовлення"
              className="group inline-flex items-center gap-2 text-[12px] text-[#8E95A5] hover:text-[#F4F4F5] rounded-md px-1.5 py-0.5 -ml-1.5 hover:bg-[#151820] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <Folder className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span className="truncate max-w-[260px] sm:max-w-[380px] font-medium text-[#D4D4D8] group-hover:text-[#F4F4F5]">
                {sourceLabel}
              </span>
              <span className="text-[#6B7280]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-[#8E95A5] whitespace-nowrap">
                {formatPluralUk(totalDaysCount, 'день', 'дні', 'днів')}
              </span>
              <span className="text-[#6B7280]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#6B7280] whitespace-nowrap">
                Оновлено {lastUpdatedLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Оновити дані з папки"
              aria-label="Оновити дані"
              className="p-1 rounded-md text-[#6B7280] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors duration-150 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#06B6D4]' : ''}`}
              />
            </button>

            {warningsCount > 0 && (
              <button
                type="button"
                onClick={() => setIsWarningsOpen(true)}
                title="Переглянути попередження парсера"
                aria-label={`Попередження парсера: ${warningsCount}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono-tabular font-medium text-[#D97706] border border-[#D97706]/35 bg-[#D97706]/10 hover:bg-[#D97706]/20 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D97706]"
              >
                <span aria-hidden="true">⚠</span>
                <span>{warningsCount}</span>
              </button>
            )}
          </div>
        </div>

      <div className="flex items-center gap-2.5 flex-wrap shrink-0">
        <div
          role="group"
          aria-label="Період аналітики"
          className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5"
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPeriodChange(opt.value)}
                aria-pressed={active}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                  active
                    ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Режим підрахунку"
          className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5"
        >
          <button
            type="button"
            onClick={() => onCountModeChange('positions')}
            aria-pressed={countMode === 'positions'}
            className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
              countMode === 'positions'
                ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            Позиції
          </button>
          <button
            type="button"
            onClick={() => onCountModeChange('unique')}
            aria-pressed={countMode === 'unique'}
            className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
              countMode === 'unique'
                ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            Замовлення
          </button>
        </div>
      </div>
    </div>

      {isWarningsOpen && warningsCount > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="parse-warnings-title"
          onClick={() => setIsWarningsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] max-h-[75vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#181B23] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[#D97706] text-[14px]" aria-hidden="true">
                  ⚠
                </span>
                <h2
                  id="parse-warnings-title"
                  className="text-[14px] font-semibold text-[#F4F4F5] truncate tabular-nums"
                >
                  Попередження парсера ({warningsCount})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsWarningsOpen(false)}
                aria-label="Закрити попередження"
                className="p-1 rounded-md text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-[#181B23] px-4 py-1">
              {warnings.map((warning) => (
                <div key={warning.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono-tabular font-medium text-[#F4F4F5] truncate">
                      {warning.fileName}
                    </span>
                    {warning.lineNumber !== null && (
                      <span className="font-mono-tabular text-[#8E95A5] shrink-0">
                        рядок {warning.lineNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-[#D4D4D8] leading-snug">
                    {warning.reason}
                  </p>
                  {warning.rawLine && (
                    <div
                      title={warning.rawLine}
                      className="bg-[#050505] border border-[#181B23] rounded-[6px] px-2.5 py-1 font-mono text-[11.5px] text-[#8E95A5] truncate"
                    >
                      {warning.rawLine}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

import { Folder, RefreshCw } from 'lucide-react';
import type { CountMode, PeriodWindow } from '../types/orders';
import { formatPluralUk } from '../utils/ordersParser';

interface HeaderBarProps {
  sourceLabel: string;
  totalDaysCount: number;
  lastUpdatedLabel: string;
  period: PeriodWindow;
  countMode: CountMode;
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
  isLoading,
  onPickFolder,
  onRefresh,
  onPeriodChange,
  onCountModeChange,
}: HeaderBarProps) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between shrink-0">
      <div className="min-w-0">
        <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[#F4F4F5] leading-tight">
          Продуктивність замовлень
        </h1>
        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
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
  );
}

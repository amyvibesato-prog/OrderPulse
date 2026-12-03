import { useEffect, useState } from 'react';
import { Check, ExternalLink, EyeOff, Folder, RefreshCw, RotateCcw, Settings, X } from 'lucide-react';
import type { CountMode, ParseWarning, PeriodWindow } from '../types/orders';
import { formatOrderCode, formatPluralUk } from '../utils/ordersParser';

type WarningsTab = 'active' | 'ignored' | 'accepted';

interface HeaderBarProps {
  sourceLabel: string;
  totalDaysCount: number;
  lastUpdatedLabel: string;
  period: PeriodWindow;
  countMode: CountMode;
  warnings: ParseWarning[];
  ignoredWarnings: ParseWarning[];
  acceptedWarnings: ParseWarning[];
  isLoading: boolean;
  onPickFolder: () => void;
  onRefresh: () => void;
  onPeriodChange: (period: PeriodWindow) => void;
  onCountModeChange: (mode: CountMode) => void;
  onIgnoreWarning: (warningKey: string) => void;
  onAcceptWarning: (warningKey: string) => void;
  onResetWarning: (warningKey: string) => void;
  onOpenInObsidian: (fileName: string) => void;
  onOpenSettings: () => void;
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
  ignoredWarnings,
  acceptedWarnings,
  isLoading,
  onPickFolder,
  onRefresh,
  onPeriodChange,
  onCountModeChange,
  onIgnoreWarning,
  onAcceptWarning,
  onResetWarning,
  onOpenInObsidian,
  onOpenSettings,
}: HeaderBarProps) {
  const [isWarningsOpen, setIsWarningsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WarningsTab>('active');
  const warningsCount = warnings.length;
  const resolvedCount = ignoredWarnings.length + acceptedWarnings.length;
  const totalTrackedWarnings = warningsCount + resolvedCount;

  useEffect(() => {
    if (totalTrackedWarnings === 0 && isWarningsOpen) {
      setIsWarningsOpen(false);
    }
  }, [totalTrackedWarnings, isWarningsOpen]);

  const handleOpenWarnings = () => {
    if (warningsCount > 0) {
      setActiveTab('active');
    } else if (ignoredWarnings.length > 0) {
      setActiveTab('ignored');
    } else {
      setActiveTab('accepted');
    }
    setIsWarningsOpen(true);
  };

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

            {warningsCount > 0 ? (
              <button
                type="button"
                onClick={handleOpenWarnings}
                title="Переглянути попередження парсера"
                aria-label={`Попередження парсера: ${warningsCount}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono-tabular font-medium text-[#D97706] border border-[#D97706]/35 bg-[#D97706]/10 hover:bg-[#D97706]/20 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D97706]"
              >
                <span aria-hidden="true">⚠</span>
                <span>{warningsCount}</span>
              </button>
            ) : resolvedCount > 0 ? (
              <button
                type="button"
                onClick={handleOpenWarnings}
                title="Ігноровані та прийняті записи парсера"
                aria-label={`Опрацьовані записи парсера: ${resolvedCount}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono-tabular font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] hover:border-[#2C3140] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
              >
                <EyeOff className="w-3 h-3 text-[#D97706]" />
                <span>{resolvedCount}</span>
              </button>
            ) : null}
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

        <button
          type="button"
          onClick={onOpenSettings}
          title="Налаштування"
          aria-label="Відкрити налаштування"
          className="h-[30px] w-[30px] inline-flex items-center justify-center rounded-[8px] bg-[#0E1014] border border-[#1E212B] text-[#8E95A5] hover:text-[#F4F4F5] hover:border-[#2C3140] hover:bg-[#151820] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

      {isWarningsOpen && totalTrackedWarnings > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="parse-warnings-title"
          onClick={() => setIsWarningsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[660px] max-h-[78vh] bg-[#0E1014] border border-[#1E212B] rounded-[10px] shadow-2xl flex flex-col overflow-hidden"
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
                  Попередження парсера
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

            <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[#181B23] bg-[#090A0D] shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium font-mono-tabular transition-colors ${
                  activeTab === 'active'
                    ? 'bg-[#D97706]/15 text-[#F59E0B] border border-[#D97706]/40'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                Помилки ({warningsCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ignored')}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium font-mono-tabular transition-colors ${
                  activeTab === 'ignored'
                    ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                Ігноровані ({ignoredWarnings.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('accepted')}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium font-mono-tabular transition-colors ${
                  activeTab === 'accepted'
                    ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35'
                    : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                }`}
              >
                Прийняті ({acceptedWarnings.length})
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-[#181B23] px-4 py-1">
              {(() => {
                const list =
                  activeTab === 'active'
                    ? warnings
                    : activeTab === 'ignored'
                      ? ignoredWarnings
                      : acceptedWarnings;

                if (list.length === 0) {
                  return (
                    <div className="py-10 text-center text-[12.5px] text-[#6B7280]">
                      {activeTab === 'active'
                        ? 'Активних попереджень немає'
                        : activeTab === 'ignored'
                          ? 'Список ігнорованих записів порожній'
                          : 'Немає прийнятих вручну записів'}
                    </div>
                  );
                }

                return list.map((warning) => {
                  const candidateEntries = warning.candidateEntries ?? [];
                  const canAccept = candidateEntries.length > 0;
                  return (
                    <div key={warning.key} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12px] flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-tabular font-medium text-[#F4F4F5] truncate">
                            {warning.fileName}
                          </span>
                          {warning.lineNumber !== null && (
                            <span className="font-mono-tabular text-[#8E95A5] shrink-0">
                              рядок {warning.lineNumber}
                            </span>
                          )}
                          {activeTab === 'accepted' && (
                            <span className="px-1.5 py-0.5 rounded text-[10.5px] font-medium text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30">
                              В статистиці
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenInObsidian(warning.fileName)}
                            title="Відкрити файл у Obsidian"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#06B6D4] border border-[#06B6D4]/35 bg-[#06B6D4]/10 hover:bg-[#06B6D4]/20 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Перейти</span>
                          </button>

                          {activeTab === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onIgnoreWarning(warning.key)}
                                title="Ігнорувати — перенести до списку ігнорованих"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#F59E0B] border border-[#D97706]/45 bg-[#D97706]/12 hover:bg-[#D97706]/25 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D97706]"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Ігнорувати</span>
                              </button>
                              {canAccept && (
                                <button
                                  type="button"
                                  onClick={() => onAcceptWarning(warning.key)}
                                  title="Прийняти як звичайне замовлення в статистику"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#10B981] border border-[#10B981]/35 bg-[#10B981]/10 hover:bg-[#10B981]/20 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Прийняти</span>
                                </button>
                              )}
                            </>
                          )}

                          {activeTab === 'ignored' && (
                            <>
                              {canAccept && (
                                <button
                                  type="button"
                                  onClick={() => onAcceptWarning(warning.key)}
                                  title="Прийняти як звичайне замовлення в статистику"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#10B981] border border-[#10B981]/35 bg-[#10B981]/10 hover:bg-[#10B981]/20 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Прийняти</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onResetWarning(warning.key)}
                                title="Повернути в список попереджень"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#151820] hover:text-[#F4F4F5] hover:border-[#2C3140] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Повернути</span>
                              </button>
                            </>
                          )}

                          {activeTab === 'accepted' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onIgnoreWarning(warning.key)}
                                title="Ігнорувати — прибрати зі статистики"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#F59E0B] border border-[#D97706]/45 bg-[#D97706]/12 hover:bg-[#D97706]/25 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D97706]"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Ігнорувати</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onResetWarning(warning.key)}
                                title="Повернути в список попереджень"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#151820] hover:text-[#F4F4F5] hover:border-[#2C3140] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Повернути</span>
                              </button>
                            </>
                          )}
                        </div>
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

                      {candidateEntries.length > 1 && (
                        <p className="text-[11.5px] text-[#8E95A5] font-mono-tabular">
                          Під заголовком{' '}
                          {formatPluralUk(
                            candidateEntries.length,
                            'позиція',
                            'позиції',
                            'позицій'
                          )}
                          :{' '}
                          {candidateEntries
                            .slice(0, 4)
                            .map((entry) => formatOrderCode(entry))
                            .join(', ')}
                          {candidateEntries.length > 4 ? '…' : ''}
                        </p>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

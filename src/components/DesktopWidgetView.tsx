import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Folder, Lock, Unlock, X } from 'lucide-react';
import type { AppSettings, CountMode, DayRecord } from '../types/orders';
import { buildAnalytics } from '../utils/analytics';
import { ProductivityChart } from './ProductivityChart';

type WidgetPeriod = 'week' | 'month' | 'quarter';

interface WidgetElectronApi {
  getWidgetState?: () => Promise<{ visible: boolean; locked: boolean }>;
  onWidgetStateChanged?: (cb: (state: { visible: boolean; locked: boolean }) => void) => () => void;
  setWidgetLocked?: (locked: boolean) => void;
  openMainWindow?: () => void;
  closeWidget?: () => void;
  close?: () => void;
}

interface ElectronAwareWindow extends Window {
  electronAPI?: WidgetElectronApi;
}

interface DesktopWidgetViewProps {
  days: DayRecord[];
  settings: AppSettings;
  isLoading: boolean;
  onPickFolder: () => void;
  onExitWidget: () => void;
}

const WIDGET_PERIODS: { value: WidgetPeriod; label: string }[] = [
  { value: 'week', label: 'Тиж' },
  { value: 'month', label: 'Міс' },
  { value: 'quarter', label: '3м' },
];

export function DesktopWidgetView({
  days,
  settings,
  isLoading,
  onPickFolder,
  onExitWidget,
}: DesktopWidgetViewProps) {
  const [period, setPeriod] = useState<WidgetPeriod>('month');
  const [countMode, setCountMode] = useState<CountMode>('positions');
  const [isLocked, setIsLocked] = useState<boolean>(false);

  const analytics = useMemo(
    () => buildAnalytics(days, period, countMode, null, settings),
    [days, period, countMode, settings]
  );

  const electronApi = (window as ElectronAwareWindow).electronAPI;

  useEffect(() => {
    let mounted = true;
    void electronApi?.getWidgetState?.().then((state) => {
      if (mounted && state) {
        setIsLocked(state.locked);
      }
    });
    const unsub = electronApi?.onWidgetStateChanged?.((state) => {
      setIsLocked(state.locked);
    });
    return () => {
      mounted = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [electronApi]);

  const handleToggleLock = () => {
    setIsLocked((prev) => {
      const next = !prev;
      electronApi?.setWidgetLocked?.(next);
      return next;
    });
  };

  const handleOpenMain = () => {
    if (electronApi?.openMainWindow) {
      electronApi.openMainWindow();
      return;
    }
    onExitWidget();
  };

  const handleCloseWidget = () => {
    if (electronApi?.closeWidget) {
      electronApi.closeWidget();
      return;
    }
    if (electronApi?.close) {
      electronApi.close();
      return;
    }
    onExitWidget();
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0E1014] border border-[#1E212B] text-[#F4F4F5] flex flex-col select-none">
      {/* Compact Draggable Top Strip (34px) */}
      <header
        className={`h-[34px] shrink-0 bg-[#090A0D] border-b border-[#181B23] px-2.5 flex items-center justify-between gap-2 ${
          isLocked ? '' : 'app-region-drag'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <svg
            width="14"
            height="14"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M2 10.5H5.5L7.6 5L10.4 15L12.7 8.5L14.3 10.5H18"
              stroke="#06B6D4"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-[12px] font-semibold tracking-tight text-[#F4F4F5] whitespace-nowrap">
            OrderPulse
          </span>
          <span className="px-1.5 py-0.5 rounded-[5px] bg-[#151820] border border-[#1E212B] text-[10.5px] font-mono-tabular text-[#8E95A5] whitespace-nowrap truncate">
            Закрито: {analytics.kpi.totalClosed} · сер.{' '}
            {analytics.kpi.avgPerWorkingDay.toFixed(1)}
          </span>
        </div>

        <div className="app-region-no-drag flex items-center gap-1.5 shrink-0">
          {/* Compact Period Toggle */}
          <div
            role="group"
            aria-label="Період віджета"
            className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[6px] p-[2px]"
          >
            {WIDGET_PERIODS.map((opt) => {
              const active = period === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  aria-pressed={active}
                  className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded-[4px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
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

          {/* Compact Count Mode Toggle */}
          <div
            role="group"
            aria-label="Режим підрахунку віджета"
            className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[6px] p-[2px]"
          >
            <button
              type="button"
              onClick={() => setCountMode('positions')}
              aria-pressed={countMode === 'positions'}
              className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded-[4px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                countMode === 'positions'
                  ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                  : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              Поз
            </button>
            <button
              type="button"
              onClick={() => setCountMode('unique')}
              aria-pressed={countMode === 'unique'}
              className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded-[4px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                countMode === 'unique'
                  ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                  : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              Зам
            </button>
          </div>

          {/* Electron IPC / Preview Controls */}
          <div className="flex items-center gap-0.5 pl-0.5 border-l border-[#181B23]">
            <button
              type="button"
              onClick={handleToggleLock}
              aria-pressed={isLocked}
              title={isLocked ? 'Розблокувати позицію' : 'Заблокувати позицію'}
              aria-label={isLocked ? 'Розблокувати позицію' : 'Заблокувати позицію'}
              className={`w-6 h-6 flex items-center justify-center rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                isLocked
                  ? 'text-[#06B6D4] bg-[rgba(6,182,212,0.12)]'
                  : 'text-[#6B7280] hover:text-[#F4F4F5] hover:bg-[#151820]'
              }`}
            >
              {isLocked ? (
                <Lock className="w-3 h-3" strokeWidth={1.8} />
              ) : (
                <Unlock className="w-3 h-3" strokeWidth={1.8} />
              )}
            </button>
            <button
              type="button"
              onClick={handleOpenMain}
              title="Відкрити головне вікно"
              aria-label="Відкрити головне вікно"
              className="w-6 h-6 flex items-center justify-center rounded text-[#6B7280] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <ExternalLink className="w-3 h-3" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={handleCloseWidget}
              title="Закрити віджет"
              aria-label="Закрити віджет"
              className="w-6 h-6 flex items-center justify-center rounded text-[#6B7280] hover:text-[#F4F4F5] hover:bg-[#1E212B] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Chart-Only Body */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {days.length === 0 && !isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
            <p className="text-[12px] text-[#8E95A5]">
              Папку Obsidian ще не обрано
            </p>
            <button
              type="button"
              onClick={onPickFolder}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <Folder className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>Обрати папку Замовлення</span>
            </button>
          </div>
        ) : (
          <ProductivityChart
            compact
            buckets={analytics.buckets}
            subtitleRange={analytics.kpi.subtitleRange}
            period={period}
            selectedBucketKey={null}
            focusedDayDate={null}
            avgPerWorkingDay={analytics.kpi.avgPerWorkingDay}
            hasMissingTimestamps={analytics.hasMissingTimestamps}
            hasData={days.length > 0}
            isLoading={isLoading}
            showDefectsChart={settings.showDefectsChart}
            onSelectBucket={() => {}}
            onDrillDownDay={() => {}}
            onClearFocusedDay={() => {}}
          />
        )}
      </main>
    </div>
  );
}

import { Clock, Download, Minus, PictureInPicture2, Square, Timer, X } from 'lucide-react';
import type { UpdaterState } from '../types/desktopBridge';

interface ElectronWindowApi {
  minimize?: () => void;
  maximize?: () => void;
  close?: () => void;
}

interface ElectronAwareWindow extends Window {
  electronAPI?: ElectronWindowApi;
}

interface TitleBarProps {
  onOpenWidget?: () => void;
  onOpenTimers?: () => void;
  activeTimersCount?: number;
  hasCompletedTimers?: boolean;
  onOpenStopwatches?: () => void;
  activeStopwatchesCount?: number;
  updaterState?: UpdaterState | null;
  onOpenUpdater?: () => void;
}

export function TitleBar({
  onOpenWidget,
  onOpenTimers,
  activeTimersCount = 0,
  hasCompletedTimers = false,
  onOpenStopwatches,
  activeStopwatchesCount = 0,
  updaterState,
  onOpenUpdater,
}: TitleBarProps) {
  const electronApi = (window as ElectronAwareWindow).electronAPI;

  return (
    <header className="h-8 shrink-0 bg-[#090A0D] border-b border-[#1A1D24] px-3.5 flex items-center justify-between select-none app-region-drag">
      <div className="flex items-center gap-2">
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M2 10.5H5.5L7.6 5L10.4 15L12.7 8.5L14.3 10.5H18"
            stroke="#06B6D4"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-[13px] font-semibold tracking-tight text-[#F4F4F5] whitespace-nowrap">
          OrderPulse
        </span>
        <span className="text-[11px] font-mono-tabular text-[#6B7280] whitespace-nowrap">
          1.10.1v
        </span>

        {onOpenWidget && (
          <button
            type="button"
            onClick={onOpenWidget}
            title="Перейти в режим віджета"
            className="app-region-no-drag ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[11px] font-medium text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] border border-transparent hover:border-[#1E212B] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
          >
            <PictureInPicture2 className="w-3 h-3 text-[#06B6D4]" strokeWidth={1.8} />
            <span>Віджет</span>
          </button>
        )}

        {onOpenTimers && (
          <button
            type="button"
            onClick={onOpenTimers}
            title="Відкрити вікно таймерів"
            className={`app-region-no-drag inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[11px] font-medium border transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
              hasCompletedTimers
                ? 'bg-[rgba(245,158,11,0.14)] border-[rgba(245,158,11,0.4)] text-[#FBBF24]'
                : activeTimersCount > 0
                  ? 'bg-[rgba(6,182,212,0.12)] border-[rgba(6,182,212,0.32)] text-[#F4F4F5]'
                  : 'text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] border-transparent hover:border-[#1E212B]'
            }`}
          >
            <Timer
              className={`w-3 h-3 ${hasCompletedTimers ? 'text-[#FBBF24]' : 'text-[#06B6D4]'}`}
              strokeWidth={1.8}
            />
            <span>Таймери</span>
            {activeTimersCount > 0 && (
              <span className="font-mono-tabular text-[10px] px-1 rounded bg-[#050505]/70 text-[#06B6D4]">
                {activeTimersCount}
              </span>
            )}
          </button>
        )}

        {onOpenStopwatches && (
          <button
            type="button"
            onClick={onOpenStopwatches}
            title="Відкрити вікно секундомірів"
            className={`app-region-no-drag inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[11px] font-medium border transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] ${
              activeStopwatchesCount > 0
                ? 'bg-[rgba(16,185,129,0.12)] border-[rgba(16,185,129,0.35)] text-[#F4F4F5]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] border-transparent hover:border-[#1E212B]'
            }`}
          >
            <Clock className="w-3 h-3 text-[#10B981]" strokeWidth={1.8} />
            <span>Секундоміри</span>
            {activeStopwatchesCount > 0 && (
              <span className="font-mono-tabular text-[10px] px-1 rounded bg-[#050505]/70 text-[#10B981]">
                {activeStopwatchesCount}
              </span>
            )}
          </button>
        )}

        {onOpenUpdater &&
          updaterState &&
          (updaterState.status === 'available' ||
            updaterState.status === 'downloading' ||
            updaterState.status === 'downloaded') && (
            <button
              type="button"
              onClick={onOpenUpdater}
              title={
                updaterState.status === 'downloaded'
                  ? 'Оновлення готове до встановлення'
                  : 'Доступна нова версія OrderPulse'
              }
              className="app-region-no-drag ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[11px] font-medium font-mono-tabular bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.38)] text-[#06B6D4] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <Download className="w-3 h-3" strokeWidth={2} />
              <span>
                {updaterState.status === 'downloaded'
                  ? `Оновити до v${updaterState.availableVersion ?? ''}`
                  : updaterState.status === 'downloading'
                    ? `Завантаження ${updaterState.progress ?? 0}%`
                    : `Доступно v${updaterState.availableVersion ?? ''}`}
              </span>
            </button>
          )}
      </div>

      <div className="app-region-no-drag flex items-center gap-1">
        <button
          type="button"
          onClick={() => electronApi?.minimize?.()}
          title="Згорнути"
          aria-label="Згорнути вікно"
          className="w-7 h-6 flex items-center justify-center rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors duration-150"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => electronApi?.maximize?.()}
          title="Розгорнути"
          aria-label="Розгорнути вікно"
          className="w-7 h-6 flex items-center justify-center rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors duration-150"
        >
          <Square className="w-3 h-3" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => electronApi?.close?.()}
          title="Закрити"
          aria-label="Закрити вікно"
          className="w-7 h-6 flex items-center justify-center rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#1E212B] transition-colors duration-150"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}

import { Minus, Square, X } from 'lucide-react';

interface ElectronWindowApi {
  minimize?: () => void;
  maximize?: () => void;
  close?: () => void;
}

interface ElectronAwareWindow extends Window {
  electronAPI?: ElectronWindowApi;
}

export function TitleBar() {
  const electronApi = (window as ElectronAwareWindow).electronAPI;

  return (
    <header className="h-8 shrink-0 bg-[#090A0D] border-b border-[#1A1D24] px-3.5 flex items-center justify-between select-none">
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
          1.0.0v
        </span>
      </div>

      <div className="flex items-center gap-1">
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

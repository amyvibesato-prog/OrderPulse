import type { KpiMetrics, PeriodWindow } from '../types/orders';
import { formatDateUk, getPeriodLabelGenitive } from '../utils/analytics';
import { formatPluralUk } from '../utils/ordersParser';

interface KpiRowProps {
  kpi: KpiMetrics;
  period: PeriodWindow;
  isLoading: boolean;
}

export function KpiRow({ kpi, period, isLoading }: KpiRowProps) {
  const periodLabel = getPeriodLabelGenitive(period);

  const deltaText =
    kpi.previousPeriodDeltaPct === null
      ? 'Немає даних за мин. період'
      : `${kpi.previousPeriodDeltaPct > 0 ? '+' : ''}${kpi.previousPeriodDeltaPct}% до мин. періоду`;

  const deltaClass =
    kpi.previousPeriodDeltaPct === null
      ? 'text-[#6B7280]'
      : kpi.previousPeriodDeltaPct > 0
      ? 'text-[#06B6D4]'
      : kpi.previousPeriodDeltaPct < 0
      ? 'text-[#D97706]'
      : 'text-[#8E95A5]';

  const avgFormatted = kpi.avgPerWorkingDay.toFixed(1);
  const defectsPctFormatted = kpi.defectsPct.toFixed(1);

  if (isLoading) {
    return (
      <section
        aria-label="Ключові показники"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0"
      >
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-5 py-4 flex flex-col items-center justify-center h-[106px] animate-pulse"
          >
            <div className="h-3.5 w-28 bg-[#151820] rounded mb-3" />
            <div className="h-7 w-16 bg-[#151820] rounded mb-2.5" />
            <div className="h-3 w-24 bg-[#151820] rounded" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Ключові показники"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0"
    >
      {/* 1. Закрито за період */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-5 py-4 flex flex-col items-center justify-center text-center">
        <span className="text-[12.5px] font-medium text-[#D4D4D8]">
          Закрито за {periodLabel}
        </span>
        <span className="mt-1 mb-1 text-[30px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {kpi.totalClosed}
        </span>
        <span className={`text-[11.5px] font-medium tabular-nums ${deltaClass}`}>
          {deltaText}
        </span>
      </div>

      {/* 2. Середнє за день */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-5 py-4 flex flex-col items-center justify-center text-center">
        <span className="text-[12.5px] font-medium text-[#D4D4D8]">
          Середнє за день
        </span>
        <span className="mt-1 mb-1 text-[30px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {avgFormatted}
        </span>
        <span className="text-[11.5px] text-[#6B7280] tabular-nums">
          {kpi.workingDaysCount === 0
            ? '0 робочих днів'
            : `${formatPluralUk(
                kpi.workingDaysCount,
                'робочий день',
                'робочі дні',
                'робочих днів'
              )}`}
        </span>
      </div>

      {/* 3. Рекорд дня */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-5 py-4 flex flex-col items-center justify-center text-center">
        <span className="text-[12.5px] font-medium text-[#D4D4D8]">Рекорд дня</span>
        <span className="mt-1 mb-1 text-[30px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {kpi.peakDay ? kpi.peakDay.count : 0}
        </span>
        <span className="text-[11.5px] font-mono-tabular text-[#6B7280]">
          {kpi.peakDay ? formatDateUk(kpi.peakDay.date) : '—'}
        </span>
      </div>

      {/* 4. Брак за період */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-5 py-4 flex flex-col items-center justify-center text-center">
        <span className="text-[12.5px] font-medium text-[#D4D4D8]">
          Брак за період
        </span>
        <span className="mt-1 mb-1 text-[30px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {kpi.defectsTotal}
        </span>
        <span className="text-[11.5px] text-[#6B7280] tabular-nums">
          {defectsPctFormatted}% від обсягу
        </span>
      </div>
    </section>
  );
}

import type { KpiMetrics, PeriodWindow } from '../types/orders';
import { formatDateUk, getPeriodLabelGenitive } from '../utils/analytics';
import { formatCurrencyUah, formatPluralUk } from '../utils/ordersParser';

interface KpiRowProps {
  kpi: KpiMetrics;
  period: PeriodWindow;
  isLoading: boolean;
  showDefectsOnly: boolean;
  onToggleDefects: () => void;
}

export function KpiRow({
  kpi,
  period,
  isLoading,
  showDefectsOnly,
  onToggleDefects,
}: KpiRowProps) {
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
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 shrink-0"
      >
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-4 py-3.5 flex flex-col items-center justify-center h-[112px] animate-pulse"
          >
            <div className="h-3.5 w-24 bg-[#151820] rounded mb-3" />
            <div className="h-7 w-16 bg-[#151820] rounded mb-2" />
            <div className="h-3 w-20 bg-[#151820] rounded" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Ключові показники"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 shrink-0"
    >
      {/* 1. Закрито за період */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-4 py-3.5 flex flex-col items-center justify-center text-center">
        <span className="text-[12px] font-medium text-[#D4D4D8]">
          Закрито за {periodLabel}
        </span>
        <span className="mt-1 mb-1 text-[28px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {kpi.totalClosed}
        </span>
        <span className={`text-[11px] font-medium tabular-nums ${deltaClass}`}>
          {deltaText}
        </span>
      </div>

      {/* 2. Середнє за день */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-4 py-3.5 flex flex-col items-center justify-center text-center">
        <span className="text-[12px] font-medium text-[#D4D4D8]">
          Середнє за день
        </span>
        <span className="mt-1 mb-1 text-[28px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {avgFormatted}
        </span>
        <span className="text-[11px] text-[#6B7280] tabular-nums">
          {kpi.workingDaysCount === 0
            ? '0 робочих днів'
            : formatPluralUk(
                kpi.workingDaysCount,
                'робочий день',
                'робочі дні',
                'робочих днів'
              )}
        </span>
      </div>

      {/* 3. Рекорд дня */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] px-4 py-3.5 flex flex-col items-center justify-center text-center">
        <span className="text-[12px] font-medium text-[#D4D4D8]">Рекорд дня</span>
        <span className="mt-1 mb-1 text-[28px] leading-tight font-bold font-mono-tabular text-[#F4F4F5]">
          {kpi.peakDay ? kpi.peakDay.count : 0}
        </span>
        <span className="text-[11px] font-mono-tabular text-[#6B7280]">
          {kpi.peakDay ? formatDateUk(kpi.peakDay.date) : '—'}
        </span>
      </div>

      {/* 4. Сума замовлень (розбитий блок: зверху загальна за період, знизу середня за період) */}
      <div className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] overflow-hidden flex flex-col divide-y divide-[#181B23]">
        <div className="flex-1 px-4 py-2 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-[#8E95A5]">
            Сума за {periodLabel}
          </span>
          <span className="mt-0.5 text-[18px] leading-tight font-bold font-mono-tabular text-[#10B981]">
            {formatCurrencyUah(kpi.ordersAmountTotal)}
          </span>
        </div>
        <div className="flex-1 px-4 py-2 flex flex-col items-center justify-center text-center bg-[#090A0D]/50">
          <span className="text-[11px] font-medium text-[#8E95A5]">
            Середня за {periodLabel}
          </span>
          <span className="mt-0.5 text-[15px] leading-tight font-semibold font-mono-tabular text-[#F4F4F5]">
            {formatCurrencyUah(kpi.ordersAmountAvgPerDay)}
          </span>
        </div>
      </div>

      {/* 5. Брак за період (розбитий на 2: зверху кількість + %, знизу сума браку та середня) */}
      <button
        type="button"
        onClick={onToggleDefects}
        aria-pressed={showDefectsOnly}
        title={
          showDefectsOnly
            ? 'Повернутися до списку замовлень'
            : 'Показати лише брак у списку'
        }
        className={`rounded-[9px] overflow-hidden flex flex-col divide-y divide-[#181B23] border text-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D97706] ${
          showDefectsOnly
            ? 'bg-[#151820] border-[#D97706]/70 shadow-[0_0_0_1px_rgba(217,119,6,0.2)]'
            : 'bg-[#0E1014] border-[#1E212B] hover:border-[#D97706]/45 hover:bg-[#12151C]'
        }`}
      >
        <div className="flex-1 w-full px-4 py-2 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium text-[#D4D4D8]">
            Брак за період
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span
              className={`text-[18px] leading-tight font-bold font-mono-tabular ${
                showDefectsOnly ? 'text-[#FBBF24]' : 'text-[#F4F4F5]'
              }`}
            >
              {kpi.defectsTotal}
            </span>
            <span
              className={`text-[11px] tabular-nums ${
                showDefectsOnly ? 'text-[#D97706] font-medium' : 'text-[#6B7280]'
              }`}
            >
              ({defectsPctFormatted}%)
            </span>
          </div>
        </div>
        <div className="flex-1 w-full px-4 py-2 flex flex-col items-center justify-center bg-[#090A0D]/50">
          <span className="text-[11px] font-medium text-[#8E95A5]">
            Сума браку · сер. {formatCurrencyUah(kpi.defectsAmountAvgPerDay)}
          </span>
          <span className="mt-0.5 text-[15px] leading-tight font-semibold font-mono-tabular text-[#F59E0B]">
            {formatCurrencyUah(kpi.defectsAmountTotal)}
          </span>
        </div>
      </button>
    </section>
  );
}

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ChartBucket, PeriodWindow } from '../types/orders';
import { formatDateUk, formatYearMonthUk } from '../utils/analytics';
import { formatCurrencyUah, formatPluralUk } from '../utils/ordersParser';

interface ProductivityChartProps {
  buckets: ChartBucket[];
  subtitleRange: string;
  period: PeriodWindow;
  selectedBucketKey: string | null;
  focusedDayDate: string | null;
  activeMonth?: string;
  isCustomMonth?: boolean;
  canPrevMonth?: boolean;
  canNextMonth?: boolean;
  avgPerWorkingDay: number;
  avgAmountPerDay?: number;
  hasMissingTimestamps: boolean;
  hasData: boolean;
  isLoading: boolean;
  compact?: boolean;
  showDefectsChart?: boolean;
  showAmountChart?: boolean;
  onSelectBucket: (key: string | null) => void;
  onDrillDownDay: (isoDate: string) => void;
  onClearFocusedDay: () => void;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  onResetMonth?: () => void;
  onToggleDefectsChart?: () => void;
  onToggleAmountChart?: () => void;
}

interface Point {
  x: number;
  y: number;
}

export function buildSmoothSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(2);
    path += ` C ${midX} ${curr.y.toFixed(2)}, ${midX} ${next.y.toFixed(2)}, ${next.x.toFixed(
      2
    )} ${next.y.toFixed(2)}`;
  }
  return path;
}

function computeNiceYMax(maxValue: number): number {
  if (maxValue <= 0) return 4;
  if (maxValue <= 4) return 4;
  const rawStep = maxValue / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  let niceStep = magnitude;
  if (residual > 5) niceStep = 10 * magnitude;
  else if (residual > 3) niceStep = 5 * magnitude;
  else if (residual > 2) niceStep = 3 * magnitude;
  else if (residual > 1) niceStep = 2 * magnitude;

  const totalStep = niceStep * 4;
  const yMax = Math.ceil(maxValue / totalStep) * totalStep;
  return Math.max(4, Math.ceil(yMax));
}

function getVisibleXLabelIndices(
  count: number,
  period: PeriodWindow,
  chartWidth: number
): Set<number> {
  const indices = new Set<number>();
  if (count === 0) return indices;

  if (period === 'week' || period === 'halfYear') {
    for (let i = 0; i < count; i += 1) indices.add(i);
    return indices;
  }

  if (period === 'year') {
    const step = chartWidth < 460 ? 2 : 1;
    for (let i = 0; i < count; i += step) indices.add(i);
    indices.add(count - 1);
    return indices;
  }

  // day, month, quarter -> ~5–6 evenly spaced ticks including last
  const desiredTicks = chartWidth < 380 ? 4 : 5;
  if (count <= desiredTicks) {
    for (let i = 0; i < count; i += 1) indices.add(i);
    return indices;
  }

  for (let t = 0; t < desiredTicks - 1; t += 1) {
    const idx = Math.round((t * (count - 1)) / (desiredTicks - 1));
    indices.add(idx);
  }
  indices.add(count - 1);
  return indices;
}

function formatCompactAmountTick(value: number): string {
  if (value === 0) return '0';
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

export function ProductivityChart({
  buckets,
  subtitleRange,
  period,
  selectedBucketKey,
  focusedDayDate,
  activeMonth,
  isCustomMonth = false,
  canPrevMonth = false,
  canNextMonth = false,
  avgPerWorkingDay,
  avgAmountPerDay = 0,
  hasMissingTimestamps,
  hasData,
  isLoading,
  compact = false,
  showDefectsChart = true,
  showAmountChart = true,
  onSelectBucket,
  onDrillDownDay,
  onClearFocusedDay,
  onPrevMonth,
  onNextMonth,
  onResetMonth,
  onToggleDefectsChart,
  onToggleAmountChart,
}: ProductivityChartProps) {
  const gradientId = useId();
  const defectGradientId = useId();
  const amountGradientId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const amountContainerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 580, height: 220 });
  const [amountSize, setAmountSize] = useState({ width: 580, height: 120 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (compact || !showAmountChart) return;
    const el = amountContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setAmountSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compact, showAmountChart]);

  // Reset hover when buckets change
  useEffect(() => {
    setHoveredIdx(null);
  }, [period, buckets.length]);

  const totalValue = useMemo(
    () => buckets.reduce((sum, b) => sum + b.value, 0),
    [buckets]
  );
  const totalDefects = useMemo(
    () => buckets.reduce((sum, b) => sum + b.defectsCount, 0),
    [buckets]
  );
  const totalOrdersAmount = useMemo(
    () =>
      Math.round(
        buckets.reduce((sum, b) => sum + b.ordersAmount, 0) * 100
      ) / 100,
    [buckets]
  );
  const totalActivity = totalValue + (showDefectsChart ? totalDefects : 0);
  const hasDefectsInBuckets = totalDefects > 0;
  const showDefectsSeries = showDefectsChart && hasDefectsInBuckets;
  const hasAmountInBuckets = totalOrdersAmount > 0;

  const padding = compact
    ? { top: 14, right: 12, bottom: 24, left: 30 }
    : { top: 20, right: 16, bottom: 30, left: 34 };
  const plotWidth = Math.max(100, size.width - padding.left - padding.right);
  const plotHeight = Math.max(70, size.height - padding.top - padding.bottom);
  const baselineY = padding.top + plotHeight;

  const maxBucketVal = useMemo(
    () =>
      buckets.reduce(
        (max, b) => Math.max(max, b.value, showDefectsChart ? b.defectsCount : 0),
        0
      ),
    [buckets, showDefectsChart]
  );
  const yMax = computeNiceYMax(maxBucketVal);

  const points: Point[] = useMemo(() => {
    if (buckets.length === 0) return [];
    if (buckets.length === 1) {
      const y = baselineY - (buckets[0].value / yMax) * plotHeight;
      return [{ x: padding.left + plotWidth / 2, y }];
    }
    return buckets.map((bucket, idx) => {
      const x = padding.left + (idx / (buckets.length - 1)) * plotWidth;
      const y = baselineY - (bucket.value / yMax) * plotHeight;
      return { x, y };
    });
  }, [buckets, baselineY, yMax, plotHeight, padding.left, plotWidth]);

  const defectPoints: Point[] = useMemo(() => {
    if (buckets.length === 0) return [];
    if (buckets.length === 1) {
      const y = baselineY - (buckets[0].defectsCount / yMax) * plotHeight;
      return [{ x: padding.left + plotWidth / 2, y }];
    }
    return buckets.map((bucket, idx) => {
      const x = padding.left + (idx / (buckets.length - 1)) * plotWidth;
      const y = baselineY - (bucket.defectsCount / yMax) * plotHeight;
      return { x, y };
    });
  }, [buckets, baselineY, yMax, plotHeight, padding.left, plotWidth]);

  const linePath = useMemo(() => buildSmoothSvgPath(points), [points]);
  const areaPath = useMemo(() => {
    if (points.length < 2) return '';
    const first = points[0];
    const last = points[points.length - 1];
    return `${linePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  }, [points, linePath, baselineY]);

  const defectLinePath = useMemo(
    () => (showDefectsSeries ? buildSmoothSvgPath(defectPoints) : ''),
    [showDefectsSeries, defectPoints]
  );
  const defectAreaPath = useMemo(() => {
    if (!showDefectsSeries || defectPoints.length < 2) return '';
    const first = defectPoints[0];
    const last = defectPoints[defectPoints.length - 1];
    return `${defectLinePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  }, [showDefectsSeries, defectPoints, defectLinePath, baselineY]);

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      value: Math.round(yMax * ratio),
      y: baselineY - ratio * plotHeight,
    }));
  }, [yMax, baselineY, plotHeight]);

  const visibleXIndices = useMemo(
    () => getVisibleXLabelIndices(buckets.length, period, plotWidth),
    [buckets.length, period, plotWidth]
  );

  const pinnedIdx = useMemo(() => {
    if (!selectedBucketKey) return -1;
    return buckets.findIndex((b) => b.key === selectedBucketKey);
  }, [buckets, selectedBucketKey]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : null;
  const activeBucket = activeIdx !== null ? buckets[activeIdx] : null;
  const activePoint = activeIdx !== null ? points[activeIdx] : null;
  const activeDefectPoint = activeIdx !== null ? defectPoints[activeIdx] : null;

  const isSingleSummaryBar =
    period === 'day' && buckets.length === 1 && buckets[0].hasMissingTime;

  const showAvgLine =
    (period === 'week' || period === 'month') &&
    avgPerWorkingDay > 0 &&
    buckets.length > 1 &&
    avgPerWorkingDay <= yMax;
  const avgY = showAvgLine
    ? baselineY - (avgPerWorkingDay / yMax) * plotHeight
    : 0;
  const avgLabelText = `сер. ${avgPerWorkingDay.toFixed(1)}`;
  const avgBadgeWidth = Math.max(54, avgLabelText.length * 6.4 + 12);
  const avgLabelY = Math.max(padding.top + 9, Math.min(baselineY - 9, avgY));

  // Separate green vector chart geometry for Revenue (₴)
  const amountPadding = { top: 12, right: 16, bottom: 22, left: 42 };
  const amountPlotWidth = Math.max(
    100,
    amountSize.width - amountPadding.left - amountPadding.right
  );
  const amountPlotHeight = Math.max(
    46,
    amountSize.height - amountPadding.top - amountPadding.bottom
  );
  const amountBaselineY = amountPadding.top + amountPlotHeight;

  const maxAmountVal = useMemo(
    () => buckets.reduce((max, b) => (b.ordersAmount > max ? b.ordersAmount : max), 0),
    [buckets]
  );
  const amountYMax = computeNiceYMax(maxAmountVal);

  const amountPoints: Point[] = useMemo(() => {
    if (buckets.length === 0) return [];
    if (buckets.length === 1) {
      const y = amountBaselineY - (buckets[0].ordersAmount / amountYMax) * amountPlotHeight;
      return [{ x: amountPadding.left + amountPlotWidth / 2, y }];
    }
    return buckets.map((bucket, idx) => {
      const x = amountPadding.left + (idx / (buckets.length - 1)) * amountPlotWidth;
      const y = amountBaselineY - (bucket.ordersAmount / amountYMax) * amountPlotHeight;
      return { x, y };
    });
  }, [buckets, amountBaselineY, amountYMax, amountPlotHeight, amountPadding.left, amountPlotWidth]);

  const amountLinePath = useMemo(
    () => (hasAmountInBuckets ? buildSmoothSvgPath(amountPoints) : ''),
    [hasAmountInBuckets, amountPoints]
  );
  const amountAreaPath = useMemo(() => {
    if (!hasAmountInBuckets || amountPoints.length < 2) return '';
    const first = amountPoints[0];
    const last = amountPoints[amountPoints.length - 1];
    return `${amountLinePath} L ${last.x.toFixed(2)} ${amountBaselineY.toFixed(
      2
    )} L ${first.x.toFixed(2)} ${amountBaselineY.toFixed(2)} Z`;
  }, [hasAmountInBuckets, amountPoints, amountLinePath, amountBaselineY]);

  const amountYTicks = useMemo(() => {
    return [0, 0.5, 1].map((ratio) => ({
      value: Math.round(amountYMax * ratio),
      y: amountBaselineY - ratio * amountPlotHeight,
    }));
  }, [amountYMax, amountBaselineY, amountPlotHeight]);

  const activeAmountPoint = activeIdx !== null ? amountPoints[activeIdx] : null;
  const showAmountAvgLine =
    !compact &&
    (period === 'week' || period === 'month') &&
    avgAmountPerDay > 0 &&
    buckets.length > 1 &&
    avgAmountPerDay <= amountYMax;
  const amountAvgY = showAmountAvgLine
    ? amountBaselineY - (avgAmountPerDay / amountYMax) * amountPlotHeight
    : 0;

  // Compute clamped tooltip coordinates
  const tooltipStyle = useMemo(() => {
    if (!activePoint || !activeBucket) return null;
    const tooltipWidth = 216;
    const tooltipHeight = activeBucket.defectsCount > 0 ? 74 : 56;
    const margin = 8;

    let left = activePoint.x - tooltipWidth / 2;
    left = Math.max(margin, Math.min(size.width - tooltipWidth - margin, left));

    let top = activePoint.y - tooltipHeight - 14;
    if (top < margin) {
      top = Math.min(size.height - tooltipHeight - margin, activePoint.y + 14);
    }

    return { left, top, width: tooltipWidth };
  }, [activePoint, activeBucket, size.width, size.height]);

  return (
    <section
      aria-label="Динаміка закритих замовлень"
      className={
        compact
          ? 'flex-1 min-h-0 flex flex-col px-2.5 pt-1.5 pb-1.5 overflow-hidden'
          : 'bg-[#0E1014] border border-[#1E212B] rounded-[9px] p-5 flex flex-col min-h-[300px] lg:min-h-0'
      }
    >
      {!compact && (
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[#F4F4F5] leading-snug">
              Динаміка закритих замовлень
            </h2>
            <div className="mt-0.5 flex items-center gap-2 flex-wrap">
              {period === 'month' && activeMonth && onPrevMonth && onNextMonth ? (
                <div className="inline-flex items-center gap-1 bg-[#090A0D] border border-[#1E212B] rounded-[6px] px-1 py-0.5">
                  <button
                    type="button"
                    onClick={onPrevMonth}
                    disabled={!canPrevMonth}
                    title="Попередній місяць"
                    aria-label="Попередній місяць"
                    className="p-0.5 rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 text-[11.5px] font-medium text-[#D4D4D8] whitespace-nowrap">
                    {isCustomMonth ? formatYearMonthUk(activeMonth) : subtitleRange}
                  </span>
                  <button
                    type="button"
                    onClick={onNextMonth}
                    disabled={!canNextMonth}
                    title="Наступний місяць"
                    aria-label="Наступний місяць"
                    className="p-0.5 rounded text-[#8E95A5] hover:text-[#F4F4F5] hover:bg-[#151820] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  {isCustomMonth && onResetMonth && (
                    <button
                      type="button"
                      onClick={onResetMonth}
                      title="Повернутися до поточного місяця"
                      aria-label="Повернутися до поточного місяця"
                      className="ml-0.5 p-0.5 rounded text-[#06B6D4] hover:bg-[rgba(6,182,212,0.14)] transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-[12px] text-[#6B7280]">{subtitleRange}</span>
              )}
              {hasMissingTimestamps && period === 'day' && (
                <span className="text-[11px] text-[#8E95A5]">
                  · Час не вказано в нотатці
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap justify-end">
            {period === 'day' && focusedDayDate && (
              <button
                type="button"
                onClick={onClearFocusedDay}
                title="Повернутися до останнього дня"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150 whitespace-nowrap"
              >
                <span>День: {formatDateUk(focusedDayDate)}</span>
                <X className="w-3 h-3 text-[#06B6D4]" />
              </button>
            )}
            {selectedBucketKey && (
              <button
                type="button"
                onClick={() => onSelectBucket(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150 whitespace-nowrap"
              >
                <span>Скинути вибір</span>
                <X className="w-3 h-3" />
              </button>
            )}
            <div className="flex items-center gap-2 text-[12px] text-[#8E95A5] whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5">
                <span className="w-2 h-2 rounded-full bg-[#06B6D4] shrink-0" />
                <span>Замовлення</span>
              </span>
              {onToggleDefectsChart ? (
                <button
                  type="button"
                  onClick={onToggleDefectsChart}
                  aria-pressed={showDefectsChart}
                  title={
                    showDefectsChart
                      ? 'Вимкнути графік браку'
                      : 'Увімкнути графік браку'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F59E0B] ${
                    showDefectsChart
                      ? 'bg-[rgba(245,158,11,0.1)] border-[rgba(245,158,11,0.3)] text-[#E4E4E7] hover:bg-[rgba(245,158,11,0.16)]'
                      : 'bg-[#090A0D] border-[#1E212B] text-[#6B7280] hover:text-[#9CA3AF] line-through'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 transition-opacity ${
                      showDefectsChart ? 'bg-[#F59E0B]' : 'bg-[#F59E0B]/30'
                    }`}
                  />
                  <span>Брак</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                  <span>Брак</span>
                </span>
              )}
              {onToggleAmountChart && (
                <button
                  type="button"
                  onClick={onToggleAmountChart}
                  aria-pressed={showAmountChart}
                  title={
                    showAmountChart
                      ? 'Вимкнути графік суми'
                      : 'Увімкнути графік суми'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] ${
                    showAmountChart
                      ? 'bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.3)] text-[#E4E4E7] hover:bg-[rgba(16,185,129,0.16)]'
                      : 'bg-[#090A0D] border-[#1E212B] text-[#6B7280] hover:text-[#9CA3AF] line-through'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 transition-opacity ${
                      showAmountChart ? 'bg-[#10B981]' : 'bg-[#10B981]/30'
                    }`}
                  />
                  <span>Сума (₴)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        className={`relative select-none ${
          compact
            ? 'flex-1 min-h-0'
            : showAmountChart
            ? 'flex-[1.55] min-h-[175px] mt-3'
            : 'flex-1 min-h-[220px] mt-3'
        }`}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {isLoading ? (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-full h-full rounded-md bg-[#151820]/40 animate-pulse" />
          </div>
        ) : totalActivity === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-center px-4">
            <p className="text-[13px] font-medium text-[#8E95A5]">
              {hasData
                ? 'Немає закритих замовлень за вибраний період'
                : 'Немає даних для відображення'}
            </p>
            <p className="mt-1 text-[12px] text-[#6B7280]">
              {hasData
                ? 'Оберіть довший період або перевірте іншу папку з нотатками.'
                : 'Оберіть папку Obsidian «Замовлення», щоб побачити динаміку.'}
            </p>
          </div>
        ) : (
          <>
            <svg
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
              className="block w-full h-full overflow-visible"
              role="img"
              aria-label="Графік динаміки закритих замовлень"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(6, 182, 212, 0.28)" />
                  <stop offset="100%" stopColor="rgba(6, 182, 212, 0.0)" />
                </linearGradient>
                <linearGradient id={defectGradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(245, 158, 11, 0.24)" />
                  <stop offset="100%" stopColor="rgba(245, 158, 11, 0.0)" />
                </linearGradient>
              </defs>

              {/* Horizontal dashed gridlines & Y-axis labels */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padding.left}
                    y1={tick.y}
                    x2={padding.left + plotWidth}
                    y2={tick.y}
                    stroke={idx === 0 ? 'rgba(255,255,255,0.08)' : 'var(--chart-grid)'}
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={padding.left - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    fill="#6B7280"
                    fontSize={10.5}
                    className="font-mono-tabular"
                  >
                    {tick.value}
                  </text>
                </g>
              ))}

              {/* Single summary bar fallback when day entries have no timestamps */}
              {isSingleSummaryBar ? (
                <g>
                  {buckets[0].value > 0 && (
                    <rect
                      x={showDefectsSeries ? points[0].x - 42 : points[0].x - 28}
                      y={points[0].y}
                      width={showDefectsSeries ? 38 : 56}
                      height={Math.max(2, baselineY - points[0].y)}
                      rx={5}
                      fill={`url(#${gradientId})`}
                      stroke="#06B6D4"
                      strokeWidth={1.5}
                    />
                  )}
                  {showDefectsSeries && defectPoints[0] && (
                    <rect
                      x={buckets[0].value > 0 ? defectPoints[0].x + 4 : defectPoints[0].x - 28}
                      y={defectPoints[0].y}
                      width={buckets[0].value > 0 ? 38 : 56}
                      height={Math.max(2, baselineY - defectPoints[0].y)}
                      rx={5}
                      fill={`url(#${defectGradientId})`}
                      stroke="#F59E0B"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              ) : (
                <>
                  {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {defectAreaPath && (
                    <path d={defectAreaPath} fill={`url(#${defectGradientId})`} />
                  )}
                  {defectLinePath && (
                    <path
                      d={defectLinePath}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </>
              )}

              {/* Average pace horizontal reference line (week & month) */}
              {showAvgLine && (
                <g className="pointer-events-none">
                  <line
                    x1={padding.left}
                    y1={avgY}
                    x2={padding.left + plotWidth}
                    y2={avgY}
                    stroke="rgba(6, 182, 212, 0.38)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                  <rect
                    x={padding.left + plotWidth - avgBadgeWidth}
                    y={avgLabelY - 8}
                    width={avgBadgeWidth}
                    height={16}
                    rx={4}
                    fill="#0E1014"
                    fillOpacity={0.92}
                    stroke="rgba(6, 182, 212, 0.25)"
                    strokeWidth={1}
                  />
                  <text
                    x={padding.left + plotWidth - avgBadgeWidth / 2}
                    y={avgLabelY + 3.2}
                    textAnchor="middle"
                    fill="rgba(6, 182, 212, 0.78)"
                    fontSize={10}
                    className="font-mono-tabular"
                  >
                    {avgLabelText}
                  </text>
                </g>
              )}

              {/* Pinned point vertical guide + ring */}
              {pinnedIdx >= 0 && points[pinnedIdx] && (
                <g>
                  <line
                    x1={points[pinnedIdx].x}
                    y1={padding.top}
                    x2={points[pinnedIdx].x}
                    y2={baselineY}
                    stroke="rgba(6, 182, 212, 0.35)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={points[pinnedIdx].x}
                    cy={points[pinnedIdx].y}
                    r={7}
                    fill="rgba(6, 182, 212, 0.18)"
                  />
                  <circle
                    cx={points[pinnedIdx].x}
                    cy={points[pinnedIdx].y}
                    r={4.5}
                    fill="#0E1014"
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                  />
                  {showDefectsSeries && defectPoints[pinnedIdx] && (
                    <>
                      <circle
                        cx={defectPoints[pinnedIdx].x}
                        cy={defectPoints[pinnedIdx].y}
                        r={6.5}
                        fill="rgba(245, 158, 11, 0.2)"
                      />
                      <circle
                        cx={defectPoints[pinnedIdx].x}
                        cy={defectPoints[pinnedIdx].y}
                        r={4}
                        fill="#0E1014"
                        stroke="#F59E0B"
                        strokeWidth={2.2}
                      />
                    </>
                  )}
                </g>
              )}

              {/* Active hover hairline + glowing dot */}
              {activePoint && (
                <g className="pointer-events-none">
                  <line
                    x1={activePoint.x}
                    y1={padding.top}
                    x2={activePoint.x}
                    y2={baselineY}
                    stroke="rgba(255, 255, 255, 0.18)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={activePoint.x}
                    cy={activePoint.y}
                    r={9}
                    fill="rgba(6, 182, 212, 0.2)"
                  />
                  <circle
                    cx={activePoint.x}
                    cy={activePoint.y}
                    r={4.5}
                    fill="#0E1014"
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                  />
                  {showDefectsSeries && activeDefectPoint && (
                    <>
                      <circle
                        cx={activeDefectPoint.x}
                        cy={activeDefectPoint.y}
                        r={8}
                        fill="rgba(245, 158, 11, 0.22)"
                      />
                      <circle
                        cx={activeDefectPoint.x}
                        cy={activeDefectPoint.y}
                        r={4}
                        fill="#0E1014"
                        stroke="#F59E0B"
                        strokeWidth={2.2}
                      />
                    </>
                  )}
                </g>
              )}

              {/* X-axis labels */}
              {buckets.map((bucket, idx) => {
                if (!visibleXIndices.has(idx) || !points[idx]) return null;
                const isFirst = idx === 0;
                const isLast = idx === buckets.length - 1;
                const anchor =
                  buckets.length === 1
                    ? 'middle'
                    : isFirst
                    ? 'start'
                    : isLast
                    ? 'end'
                    : 'middle';

                return (
                  <text
                    key={bucket.key}
                    x={points[idx].x}
                    y={baselineY + 18}
                    textAnchor={anchor}
                    fill={
                      selectedBucketKey === bucket.key || hoveredIdx === idx
                        ? '#D4D4D8'
                        : '#6B7280'
                    }
                    fontSize={11}
                    className="font-mono-tabular transition-colors duration-150"
                  >
                    {bucket.axisLabel}
                  </text>
                );
              })}

              {/* Invisible interactive hit-columns across the chart width */}
              {buckets.map((bucket, idx) => {
                const currX = points[idx]?.x ?? padding.left;
                const prevX =
                  idx > 0
                    ? (points[idx - 1].x + currX) / 2
                    : padding.left;
                const nextX =
                  idx < buckets.length - 1
                    ? (currX + points[idx + 1].x) / 2
                    : padding.left + plotWidth;

                const colWidth = Math.max(4, nextX - prevX);

                return (
                  <rect
                    key={`hit-${bucket.key}`}
                    x={prevX}
                    y={padding.top}
                    width={colWidth}
                    height={plotHeight + 24}
                    fill="transparent"
                    className={compact ? 'cursor-default' : 'cursor-pointer'}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseMove={() => {
                      if (hoveredIdx !== idx) setHoveredIdx(idx);
                    }}
                    onClick={() => {
                      if (!compact) {
                        onSelectBucket(
                          selectedBucketKey === bucket.key ? null : bucket.key
                        );
                      }
                    }}
                    onDoubleClick={() => {
                      if (
                        !compact &&
                        (period === 'week' || period === 'month') &&
                        bucket.startDate === bucket.endDate
                      ) {
                        onDrillDownDay(bucket.startDate);
                      }
                    }}
                  />
                );
              })}
            </svg>

            {/* Floating dark tooltip, auto-clamped inside chart bounds */}
            {activeBucket && tooltipStyle && (
              <div
                style={{
                  left: `${tooltipStyle.left}px`,
                  top: `${tooltipStyle.top}px`,
                  width: `${tooltipStyle.width}px`,
                }}
                className="pointer-events-none absolute z-20 bg-[#151820] border border-[#1E212B] rounded-[8px] px-3 py-2 shadow-xl"
              >
                <div className="text-[11.5px] font-medium text-[#D4D4D8] truncate">
                  {activeBucket.tooltipTitle}
                </div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-[#F4F4F5] tabular-nums">
                  {formatPluralUk(
                    activeBucket.positionsCount,
                    'позиція',
                    'позиції',
                    'позицій'
                  )}{' '}
                  <span className="text-[#8E95A5] font-normal">
                    (
                    {formatPluralUk(
                      activeBucket.uniqueCount,
                      'замовлення',
                      'замовлення',
                      'замовлень'
                    )}
                    )
                  </span>
                </div>
                {activeBucket.ordersAmount > 0 && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#10B981] tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                    <span>Сума: {formatCurrencyUah(activeBucket.ordersAmount)}</span>
                  </div>
                )}
                {activeBucket.defectsCount > 0 && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#F59E0B] tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" />
                    <span>
                      Брак: {activeBucket.defectsCount}
                      {activeBucket.defectsAmount > 0
                        ? ` (${formatCurrencyUah(activeBucket.defectsAmount)})`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Dedicated Green Vector Revenue Chart (same screen, below orders/defects) */}
      {!compact && showAmountChart && (
        <div className="mt-3 pt-3 border-t border-[#181B23] flex-1 min-h-[125px] flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#D4D4D8]">
              <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
              <span>Динаміка суми замовлень</span>
            </div>
            <span className="text-[11.5px] font-mono-tabular text-[#10B981]">
              {formatCurrencyUah(totalOrdersAmount)}
            </span>
          </div>

          <div
            ref={amountContainerRef}
            className="relative flex-1 min-h-[96px] mt-1 select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {isLoading ? (
              <div className="w-full h-full rounded-md bg-[#151820]/40 animate-pulse" />
            ) : !hasAmountInBuckets ? (
              <div className="w-full h-full flex items-center justify-center text-center px-3">
                <span className="text-[11.5px] text-[#6B7280]">
                  Немає вказаних сум за вибраний період (додайте через ПКМ → «Вписати суму»)
                </span>
              </div>
            ) : (
              <svg
                width={amountSize.width}
                height={amountSize.height}
                viewBox={`0 0 ${amountSize.width} ${amountSize.height}`}
                className="block w-full h-full overflow-visible"
                role="img"
                aria-label="Векторний графік суми замовлень у гривнях"
              >
                <defs>
                  <linearGradient id={amountGradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(16, 185, 129, 0.28)" />
                    <stop offset="100%" stopColor="rgba(16, 185, 129, 0.0)" />
                  </linearGradient>
                </defs>

                {/* Horizontal gridlines & compact Y labels */}
                {amountYTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={amountPadding.left}
                      y1={tick.y}
                      x2={amountPadding.left + amountPlotWidth}
                      y2={tick.y}
                      stroke={idx === 0 ? 'rgba(255,255,255,0.08)' : 'var(--chart-grid)'}
                      strokeDasharray={idx === 0 ? undefined : '3 3'}
                      strokeWidth={1}
                    />
                    <text
                      x={amountPadding.left - 8}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      fill="#6B7280"
                      fontSize={10}
                      className="font-mono-tabular"
                    >
                      {formatCompactAmountTick(tick.value)}
                    </text>
                  </g>
                ))}

                {/* Single summary bar or smooth green Bezier curve */}
                {isSingleSummaryBar ? (
                  <rect
                    x={amountPoints[0].x - 24}
                    y={amountPoints[0].y}
                    width={48}
                    height={Math.max(2, amountBaselineY - amountPoints[0].y)}
                    rx={5}
                    fill={`url(#${amountGradientId})`}
                    stroke="#10B981"
                    strokeWidth={1.5}
                  />
                ) : (
                  <>
                    {amountAreaPath && (
                      <path d={amountAreaPath} fill={`url(#${amountGradientId})`} />
                    )}
                    {amountLinePath && (
                      <path
                        d={amountLinePath}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </>
                )}

                {/* Average daily amount reference line */}
                {showAmountAvgLine && (
                  <line
                    x1={amountPadding.left}
                    y1={amountAvgY}
                    x2={amountPadding.left + amountPlotWidth}
                    y2={amountAvgY}
                    stroke="rgba(16, 185, 129, 0.4)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                )}

                {/* Pinned point */}
                {pinnedIdx >= 0 && amountPoints[pinnedIdx] && (
                  <g>
                    <line
                      x1={amountPoints[pinnedIdx].x}
                      y1={amountPadding.top}
                      x2={amountPoints[pinnedIdx].x}
                      y2={amountBaselineY}
                      stroke="rgba(16, 185, 129, 0.35)"
                      strokeWidth={1}
                    />
                    <circle
                      cx={amountPoints[pinnedIdx].x}
                      cy={amountPoints[pinnedIdx].y}
                      r={6.5}
                      fill="rgba(16, 185, 129, 0.2)"
                    />
                    <circle
                      cx={amountPoints[pinnedIdx].x}
                      cy={amountPoints[pinnedIdx].y}
                      r={4}
                      fill="#0E1014"
                      stroke="#10B981"
                      strokeWidth={2.2}
                    />
                  </g>
                )}

                {/* Synchronized hover dot & hairline */}
                {activeAmountPoint && (
                  <g className="pointer-events-none">
                    <line
                      x1={activeAmountPoint.x}
                      y1={amountPadding.top}
                      x2={activeAmountPoint.x}
                      y2={amountBaselineY}
                      stroke="rgba(255, 255, 255, 0.16)"
                      strokeWidth={1}
                    />
                    <circle
                      cx={activeAmountPoint.x}
                      cy={activeAmountPoint.y}
                      r={8}
                      fill="rgba(16, 185, 129, 0.22)"
                    />
                    <circle
                      cx={activeAmountPoint.x}
                      cy={activeAmountPoint.y}
                      r={4}
                      fill="#0E1014"
                      stroke="#10B981"
                      strokeWidth={2.2}
                    />
                  </g>
                )}

                {/* X-axis labels */}
                {buckets.map((bucket, idx) => {
                  if (!visibleXIndices.has(idx) || !amountPoints[idx]) return null;
                  const isFirst = idx === 0;
                  const isLast = idx === buckets.length - 1;
                  const anchor =
                    buckets.length === 1
                      ? 'middle'
                      : isFirst
                      ? 'start'
                      : isLast
                      ? 'end'
                      : 'middle';
                  return (
                    <text
                      key={`amt-x-${bucket.key}`}
                      x={amountPoints[idx].x}
                      y={amountBaselineY + 15}
                      textAnchor={anchor}
                      fill={
                        selectedBucketKey === bucket.key || hoveredIdx === idx
                          ? '#D4D4D8'
                          : '#6B7280'
                      }
                      fontSize={10}
                      className="font-mono-tabular"
                    >
                      {bucket.axisLabel}
                    </text>
                  );
                })}

                {/* Interactive hit-columns synced with main chart */}
                {buckets.map((bucket, idx) => {
                  const currX = amountPoints[idx]?.x ?? amountPadding.left;
                  const prevX =
                    idx > 0
                      ? (amountPoints[idx - 1].x + currX) / 2
                      : amountPadding.left;
                  const nextX =
                    idx < buckets.length - 1
                      ? (currX + amountPoints[idx + 1].x) / 2
                      : amountPadding.left + amountPlotWidth;
                  const colWidth = Math.max(4, nextX - prevX);
                  return (
                    <rect
                      key={`amt-hit-${bucket.key}`}
                      x={prevX}
                      y={amountPadding.top}
                      width={colWidth}
                      height={amountPlotHeight + 20}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseMove={() => {
                        if (hoveredIdx !== idx) setHoveredIdx(idx);
                      }}
                      onClick={() => {
                        onSelectBucket(
                          selectedBucketKey === bucket.key ? null : bucket.key
                        );
                      }}
                      onDoubleClick={() => {
                        if (
                          (period === 'week' || period === 'month') &&
                          bucket.startDate === bucket.endDate
                        ) {
                          onDrillDownDay(bucket.startDate);
                        }
                      }}
                    />
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

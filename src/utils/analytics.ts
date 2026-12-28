import type {
  AppSettings,
  ChartBucket,
  CountMode,
  DayRecord,
  KpiMetrics,
  PeriodCalendarMode,
  PeriodWindow,
  TimeFormat,
  WeekMode,
  WeekStartsOn,
} from '../types/orders';

const FALLBACK_SETTINGS: AppSettings = {
  weekMode: 'rolling7',
  periodCalendarMode: 'rolling',
  weekStartsOn: 'monday',
  timeFormat: '24h',
  parserRules: {
    ordersHeaders: ['Замовлення', 'Закриті замовлення'],
    defectsHeaders: ['Брак'],
    ignoredHeaders: ['Обід'],
  },
  quickCaptureEnabled: true,
  autoCreateDailyTemplate: true,
  dailyTemplatePath: '',
  contextMenuEnabled: false,
  workFolderTemplates: [
    {
      id: 'default',
      name: 'Стандартний',
      withDateByDefault: true,
      folders: ['Затвердження', 'Оригінали', 'Робочі', 'Друк'],
    },
  ],
  lastWorkFolderTemplateId: 'default',
  openCreatedWorkFolder: false,
  showDefectsChart: true,
  showAmountChart: true,
  promptAmountOnCapture: true,
  promptCheckPathOnCapture: true,
};

const UK_MONTHS_NOMINATIVE = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
];

const UK_MONTHS_SHORT_DOT = [
  'Січ.',
  'Лют.',
  'Бер.',
  'Квіт.',
  'Трав.',
  'Черв.',
  'Лип.',
  'Серп.',
  'Вер.',
  'Жовт.',
  'Лист.',
  'Груд.',
];

const UK_MONTHS_SHORT_3 = [
  'Січ',
  'Лют',
  'Бер',
  'Кві',
  'Тра',
  'Чер',
  'Лип',
  'Сер',
  'Вер',
  'Жов',
  'Лис',
  'Гру',
];

// JS getDay(): 0=Sun..6=Sat
const UK_WEEKDAYS_SHORT = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(isoDate: string, deltaDays: number): string {
  const dt = parseIsoDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDate(dt);
}

export function getWeekStart(isoDate: string, weekStartsOn: WeekStartsOn): string {
  const dt = parseIsoDate(isoDate);
  const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff =
    weekStartsOn === 'sunday'
      ? -dayOfWeek
      : dayOfWeek === 0
      ? -6
      : 1 - dayOfWeek;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return formatIsoDate(dt);
}

export function getIsoWeekMonday(isoDate: string): string {
  return getWeekStart(isoDate, 'monday');
}

export function formatTimeDisplay(hhmm: string, timeFormat: TimeFormat): string {
  if (timeFormat === '24h') return hhmm;
  const parts = hhmm.split(':');
  if (parts.length < 2) return hhmm;
  const h = Number(parts[0]);
  const m = parts[1];
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatHourAxisLabel(hour: number, timeFormat: TimeFormat): string {
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${suffix}`;
}

export function formatHourRangeTooltip(hour: number, timeFormat: TimeFormat): string {
  if (timeFormat === '24h') {
    const hh = String(hour).padStart(2, '0');
    return `${hh}:00–${hh}:59`;
  }
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}–${h12}:59 ${suffix}`;
}

export function formatDateUk(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}.${m}.${y}`;
}

export function formatShortDateUk(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  if (!m || !d) return isoDate;
  return `${d}.${m}`;
}

export function formatWeekdayShortUk(isoDate: string): string {
  const dt = parseIsoDate(isoDate);
  return UK_WEEKDAYS_SHORT[dt.getUTCDay()] ?? '';
}

export function formatRelativeDayLabel(isoDate: string, referenceEndDate: string): string {
  const formatted = formatDateUk(isoDate);
  if (isoDate === referenceEndDate) {
    return `Сьогодні · ${formatted}`;
  }
  if (isoDate === addDays(referenceEndDate, -1)) {
    return `Вчора · ${formatted}`;
  }
  return `${formatWeekdayShortUk(isoDate)}, ${formatted}`;
}

export function getReferenceEndDate(days: DayRecord[]): string {
  if (days.length === 0) {
    return getTodayIsoLocal();
  }
  let latestWithActivity: string | null = null;
  let latestAny = days[0].date;
  for (const day of days) {
    if (day.date > latestAny) {
      latestAny = day.date;
    }
    if (
      (day.positionCount > 0 || day.defects.length > 0) &&
      (latestWithActivity === null || day.date > latestWithActivity)
    ) {
      latestWithActivity = day.date;
    }
  }
  return latestWithActivity ?? latestAny;
}

export function shiftYearMonth(yyyyMm: string, deltaMonths: number): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatYearMonthUk(yyyyMm: string): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const mIdx = Number(mStr) - 1;
  if (Number.isNaN(y) || mIdx < 0 || mIdx > 11) return yyyyMm;
  return `${UK_MONTHS_NOMINATIVE[mIdx]} ${y}`;
}

function getPeriodDateBounds(
  referenceEndDate: string,
  period: PeriodWindow,
  weekMode: WeekMode,
  periodCalendarMode: PeriodCalendarMode,
  weekStartsOn: WeekStartsOn,
  focusedMonth?: string | null
): {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
} {
  const endDate = referenceEndDate;

  if (period === 'day') {
    const prevDate = addDays(endDate, -1);
    return {
      startDate: endDate,
      endDate,
      prevStartDate: prevDate,
      prevEndDate: prevDate,
    };
  }

  if (period === 'week') {
    if (weekMode === 'calendar') {
      const startDate = getWeekStart(endDate, weekStartsOn);
      const prevEndDate = addDays(startDate, -1);
      const prevStartDate = addDays(startDate, -7);
      return { startDate, endDate, prevStartDate, prevEndDate };
    }
    const startDate = addDays(endDate, -6);
    const prevEndDate = addDays(startDate, -1);
    const prevStartDate = addDays(prevEndDate, -6);
    return { startDate, endDate, prevStartDate, prevEndDate };
  }

  const endDt = parseIsoDate(endDate);
  const endYear = endDt.getUTCFullYear();
  const endMonth = endDt.getUTCMonth();

  if (period === 'month') {
    if (focusedMonth && /^\d{4}-\d{2}$/.test(focusedMonth)) {
      const [fy, fm] = focusedMonth.split('-').map(Number);
      const mStartDt = new Date(Date.UTC(fy, fm - 1, 1));
      const mEndDt = new Date(Date.UTC(fy, fm, 0));
      const prevStartDt = new Date(Date.UTC(fy, fm - 2, 1));
      const prevEndDt = new Date(Date.UTC(fy, fm - 1, 0));
      return {
        startDate: formatIsoDate(mStartDt),
        endDate: formatIsoDate(mEndDt),
        prevStartDate: formatIsoDate(prevStartDt),
        prevEndDate: formatIsoDate(prevEndDt),
      };
    }
    if (periodCalendarMode === 'calendar') {
      const startDt = new Date(Date.UTC(endYear, endMonth, 1));
      const prevStartDt = new Date(Date.UTC(endYear, endMonth - 1, 1));
      const prevEndDt = new Date(Date.UTC(endYear, endMonth, 0));
      return {
        startDate: formatIsoDate(startDt),
        endDate,
        prevStartDate: formatIsoDate(prevStartDt),
        prevEndDate: formatIsoDate(prevEndDt),
      };
    }
    const startDate = addDays(endDate, -29);
    const prevEndDate = addDays(startDate, -1);
    const prevStartDate = addDays(prevEndDate, -29);
    return { startDate, endDate, prevStartDate, prevEndDate };
  }

  if (period === 'quarter') {
    if (periodCalendarMode === 'calendar') {
      const qStartMonth = Math.floor(endMonth / 3) * 3;
      const startDt = new Date(Date.UTC(endYear, qStartMonth, 1));
      const prevStartDt = new Date(Date.UTC(endYear, qStartMonth - 3, 1));
      const prevEndDt = new Date(Date.UTC(endYear, qStartMonth, 0));
      return {
        startDate: formatIsoDate(startDt),
        endDate,
        prevStartDate: formatIsoDate(prevStartDt),
        prevEndDate: formatIsoDate(prevEndDt),
      };
    }
    const currentWeekStart = getWeekStart(endDate, weekStartsOn);
    const startDate = addDays(currentWeekStart, -12 * 7);
    const prevEndDate = addDays(startDate, -1);
    const prevStartDate = addDays(startDate, -13 * 7);
    return { startDate, endDate, prevStartDate, prevEndDate };
  }

  if (period === 'halfYear') {
    if (periodCalendarMode === 'calendar') {
      const hStartMonth = endMonth < 6 ? 0 : 6;
      const startDt = new Date(Date.UTC(endYear, hStartMonth, 1));
      const prevStartDt = new Date(Date.UTC(endYear, hStartMonth - 6, 1));
      const prevEndDt = new Date(Date.UTC(endYear, hStartMonth, 0));
      return {
        startDate: formatIsoDate(startDt),
        endDate,
        prevStartDate: formatIsoDate(prevStartDt),
        prevEndDate: formatIsoDate(prevEndDt),
      };
    }
    const startDt = new Date(Date.UTC(endYear, endMonth - 5, 1));
    const prevStartDt = new Date(Date.UTC(endYear, endMonth - 11, 1));
    const prevEndDt = new Date(Date.UTC(endYear, endMonth - 5, 0));
    return {
      startDate: formatIsoDate(startDt),
      endDate,
      prevStartDate: formatIsoDate(prevStartDt),
      prevEndDate: formatIsoDate(prevEndDt),
    };
  }

  // year
  if (periodCalendarMode === 'calendar') {
    const startDt = new Date(Date.UTC(endYear, 0, 1));
    const prevStartDt = new Date(Date.UTC(endYear - 1, 0, 1));
    const prevEndDt = new Date(Date.UTC(endYear - 1, 11, 31));
    return {
      startDate: formatIsoDate(startDt),
      endDate,
      prevStartDate: formatIsoDate(prevStartDt),
      prevEndDate: formatIsoDate(prevEndDt),
    };
  }
  const startDt = new Date(Date.UTC(endYear, endMonth - 11, 1));
  const prevStartDt = new Date(Date.UTC(endYear, endMonth - 23, 1));
  const prevEndDt = new Date(Date.UTC(endYear, endMonth - 11, 0));
  return {
    startDate: formatIsoDate(startDt),
    endDate,
    prevStartDate: formatIsoDate(prevStartDt),
    prevEndDate: formatIsoDate(prevEndDt),
  };
}

function formatSubtitleRange(startDate: string, endDate: string): string {
  const startDt = parseIsoDate(startDate);
  const endDt = parseIsoDate(endDate);

  if (startDate === endDate) {
    return `${formatWeekdayShortUk(endDate)}, ${formatDateUk(endDate)}`;
  }

  const startYear = startDt.getUTCFullYear();
  const endYear = endDt.getUTCFullYear();
  const startMonth = UK_MONTHS_NOMINATIVE[startDt.getUTCMonth()];
  const endMonth = UK_MONTHS_NOMINATIVE[endDt.getUTCMonth()];

  if (startYear === endYear && startDt.getUTCMonth() === endDt.getUTCMonth()) {
    return `${endMonth} ${endYear}`;
  }
  if (startYear === endYear) {
    return `${startMonth} — ${endMonth} ${endYear}`;
  }
  return `${startMonth} ${startYear} — ${endMonth} ${endYear}`;
}

export function getPeriodLabelGenitive(period: PeriodWindow): string {
  switch (period) {
    case 'day':
      return 'день';
    case 'week':
      return 'тиждень';
    case 'month':
      return 'місяць';
    case 'quarter':
      return '3 місяці';
    case 'halfYear':
      return 'пів року';
    case 'year':
      return 'рік';
  }
}

export interface AnalyticsResult {
  buckets: ChartBucket[];
  kpi: KpiMetrics;
  periodDays: DayRecord[];
  referenceEndDate: string;
  hasMissingTimestamps: boolean;
}

export function buildAnalytics(
  allDays: DayRecord[],
  period: PeriodWindow,
  countMode: CountMode,
  focusedDayDate?: string | null,
  settings: AppSettings = FALLBACK_SETTINGS,
  focusedMonth?: string | null
): AnalyticsResult {
  const referenceEndDate = getReferenceEndDate(allDays);
  const effectiveEndDate =
    period === 'day' && focusedDayDate ? focusedDayDate : referenceEndDate;
  const { startDate, endDate, prevStartDate, prevEndDate } = getPeriodDateBounds(
    effectiveEndDate,
    period,
    settings.weekMode,
    settings.periodCalendarMode,
    settings.weekStartsOn,
    focusedMonth
  );

  const dayMap = new Map<string, DayRecord>();
  for (const day of allDays) {
    dayMap.set(day.date, day);
  }

  const periodDays = allDays
    .filter((d) => d.date >= startDate && d.date <= endDate)
    .sort((a, b) => b.date.localeCompare(a.date));

  const prevDays = allDays.filter((d) => d.date >= prevStartDate && d.date <= prevEndDate);

  const getDayCount = (day: DayRecord) =>
    countMode === 'positions' ? day.positionCount : day.uniqueOrderCount;

  const totalClosed = periodDays.reduce((sum, d) => sum + getDayCount(d), 0);
  const prevTotalClosed = prevDays.reduce((sum, d) => sum + getDayCount(d), 0);

  const previousPeriodDeltaPct =
    prevTotalClosed > 0
      ? Math.round(((totalClosed - prevTotalClosed) / prevTotalClosed) * 100)
      : null;

  const workingDays = periodDays.filter(
    (d) => d.positionCount > 0 || d.defects.length > 0
  );
  const workingDaysCount = workingDays.length;
  const avgPerWorkingDay =
    workingDaysCount > 0 ? Math.round((totalClosed / workingDaysCount) * 10) / 10 : 0;

  let peakDay: { count: number; date: string } | null = null;
  for (const day of workingDays) {
    const c = getDayCount(day);
    if (!peakDay || c > peakDay.count || (c === peakDay.count && day.date > peakDay.date)) {
      peakDay = { count: c, date: day.date };
    }
  }

  const totalPositions = periodDays.reduce((sum, d) => sum + d.positionCount, 0);
  const defectsTotal = periodDays.reduce((sum, d) => sum + d.defects.length, 0);
  const defectDenominator = totalPositions + defectsTotal;
  const defectsPct =
    defectDenominator > 0
      ? Math.round((defectsTotal / defectDenominator) * 1000) / 10
      : 0;

  let ordersAmountTotal = 0;
  let ordersAmountDaysCount = 0;
  let defectsAmountTotal = 0;
  let defectsAmountDaysCount = 0;

  for (const day of periodDays) {
    let dayOrderAmt = 0;
    let dayHasOrderAmt = false;
    for (const o of day.orders) {
      if (typeof o.amount === 'number' && Number.isFinite(o.amount)) {
        dayOrderAmt += o.amount;
        dayHasOrderAmt = true;
      }
    }
    if (dayHasOrderAmt) {
      ordersAmountTotal += dayOrderAmt;
      ordersAmountDaysCount += 1;
    }

    let dayDefectAmt = 0;
    let dayHasDefectAmt = false;
    for (const d of day.defects) {
      if (typeof d.amount === 'number' && Number.isFinite(d.amount)) {
        dayDefectAmt += d.amount;
        dayHasDefectAmt = true;
      }
    }
    if (dayHasDefectAmt) {
      defectsAmountTotal += dayDefectAmt;
      defectsAmountDaysCount += 1;
    }
  }

  ordersAmountTotal = Math.round(ordersAmountTotal * 100) / 100;
  const ordersAmountAvgPerDay =
    ordersAmountDaysCount > 0
      ? Math.round((ordersAmountTotal / ordersAmountDaysCount) * 100) / 100
      : 0;

  defectsAmountTotal = Math.round(defectsAmountTotal * 100) / 100;
  const defectsAmountAvgPerDay =
    defectsAmountDaysCount > 0
      ? Math.round((defectsAmountTotal / defectsAmountDaysCount) * 100) / 100
      : 0;

  let hasMissingTimestamps = false;
  const buckets: ChartBucket[] = [];

  if (period === 'day') {
    const dayRecord = dayMap.get(endDate);
    if (!dayRecord || (dayRecord.orders.length === 0 && dayRecord.defects.length === 0)) {
      for (let h = 8; h <= 19; h += 1) {
        const hh = String(h).padStart(2, '0');
        buckets.push({
          key: `${endDate}-${hh}`,
          axisLabel: formatHourAxisLabel(h, settings.timeFormat),
          tooltipTitle: `${formatDateUk(endDate)} · ${formatHourRangeTooltip(h, settings.timeFormat)}`,
          startDate: endDate,
          endDate,
          positionsCount: 0,
          uniqueCount: 0,
          defectsCount: 0,
          ordersAmount: 0,
          defectsAmount: 0,
          value: 0,
          hour: h,
        });
      }
    } else {
      const allDayEntries = [...dayRecord.orders, ...dayRecord.defects];
      const timedEntries = allDayEntries.filter((o) => o.time !== null);
      if (timedEntries.length === 0) {
        hasMissingTimestamps = true;
        const dayOrdersAmt =
          Math.round(
            dayRecord.orders.reduce((s, o) => s + (o.amount ?? 0), 0) * 100
          ) / 100;
        const dayDefectsAmt =
          Math.round(
            dayRecord.defects.reduce((s, d) => s + (d.amount ?? 0), 0) * 100
          ) / 100;
        buckets.push({
          key: `${endDate}-all`,
          axisLabel: formatShortDateUk(endDate),
          tooltipTitle: `${formatWeekdayShortUk(endDate)}, ${formatDateUk(endDate)}`,
          startDate: endDate,
          endDate,
          positionsCount: dayRecord.positionCount,
          uniqueCount: dayRecord.uniqueOrderCount,
          defectsCount: dayRecord.defects.length,
          ordersAmount: dayOrdersAmt,
          defectsAmount: dayDefectsAmt,
          value:
            countMode === 'positions'
              ? dayRecord.positionCount
              : dayRecord.uniqueOrderCount,
          hasMissingTime: true,
        });
      } else {
        if (timedEntries.length < allDayEntries.length) {
          hasMissingTimestamps = true;
        }
        let minHour = 8;
        let maxHour = 19;
        for (const o of timedEntries) {
          const hour = Number(o.time!.split(':')[0]);
          if (!Number.isNaN(hour)) {
            if (hour < minHour) minHour = hour;
            if (hour > maxHour) maxHour = hour;
          }
        }

        for (let h = minHour; h <= maxHour; h += 1) {
          const hh = String(h).padStart(2, '0');
          const hourOrders = dayRecord.orders.filter((o) => {
            if (!o.time) return false;
            return Number(o.time.split(':')[0]) === h;
          });
          const hourDefects = dayRecord.defects.filter((d) => {
            if (!d.time) return false;
            return Number(d.time.split(':')[0]) === h;
          });
          const uniqueCount = new Set(hourOrders.map((o) => o.orderNumber)).size;
          const positionsCount = hourOrders.length;
          const hourOrdersAmt =
            Math.round(
              hourOrders.reduce((s, o) => s + (o.amount ?? 0), 0) * 100
            ) / 100;
          const hourDefectsAmt =
            Math.round(
              hourDefects.reduce((s, d) => s + (d.amount ?? 0), 0) * 100
            ) / 100;

          buckets.push({
            key: `${endDate}-${hh}`,
            axisLabel: formatHourAxisLabel(h, settings.timeFormat),
            tooltipTitle: `${formatDateUk(endDate)} · ${formatHourRangeTooltip(h, settings.timeFormat)}`,
            startDate: endDate,
            endDate,
            positionsCount,
            uniqueCount,
            defectsCount: hourDefects.length,
            ordersAmount: hourOrdersAmt,
            defectsAmount: hourDefectsAmt,
            value: countMode === 'positions' ? positionsCount : uniqueCount,
            hour: h,
          });
        }
      }
    }
  } else if (period === 'week' || period === 'month') {
    for (let iso = startDate; iso <= endDate; iso = addDays(iso, 1)) {
      const record = dayMap.get(iso);
      if (!record || (record.positionCount === 0 && record.defects.length === 0)) {
        continue;
      }

      const positionsCount = record.positionCount;
      const uniqueCount = record.uniqueOrderCount;
      const defectsCount = record.defects.length;
      const ordersAmount =
        Math.round(
          record.orders.reduce((s, o) => s + (o.amount ?? 0), 0) * 100
        ) / 100;
      const defectsAmount =
        Math.round(
          record.defects.reduce((s, d) => s + (d.amount ?? 0), 0) * 100
        ) / 100;

      buckets.push({
        key: iso,
        axisLabel:
          period === 'week'
            ? `${formatWeekdayShortUk(iso)} ${formatShortDateUk(iso)}`
            : formatShortDateUk(iso),
        tooltipTitle: `${formatWeekdayShortUk(iso)}, ${formatDateUk(iso)}`,
        startDate: iso,
        endDate: iso,
        positionsCount,
        uniqueCount,
        defectsCount,
        ordersAmount,
        defectsAmount,
        value: countMode === 'positions' ? positionsCount : uniqueCount,
      });
    }
  } else if (period === 'quarter') {
    const firstWeekStart = getWeekStart(startDate, settings.weekStartsOn);
    for (let wStart = firstWeekStart; wStart <= endDate; wStart = addDays(wStart, 7)) {
      const clampedStart = wStart < startDate ? startDate : wStart;
      const rawEnd = addDays(wStart, 6);
      const wEnd = rawEnd > endDate ? endDate : rawEnd;

      let positionsCount = 0;
      let uniqueCount = 0;
      let defectsCount = 0;
      let ordersAmount = 0;
      let defectsAmount = 0;

      for (let cur = clampedStart; cur <= wEnd; cur = addDays(cur, 1)) {
        const record = dayMap.get(cur);
        if (record) {
          positionsCount += record.positionCount;
          uniqueCount += record.uniqueOrderCount;
          defectsCount += record.defects.length;
          ordersAmount += record.orders.reduce((s, o) => s + (o.amount ?? 0), 0);
          defectsAmount += record.defects.reduce((s, d) => s + (d.amount ?? 0), 0);
        }
      }

      buckets.push({
        key: `w-${clampedStart}`,
        axisLabel: formatShortDateUk(clampedStart),
        tooltipTitle: `${formatShortDateUk(clampedStart)} — ${formatDateUk(wEnd)}`,
        startDate: clampedStart,
        endDate: wEnd,
        positionsCount,
        uniqueCount,
        defectsCount,
        ordersAmount: Math.round(ordersAmount * 100) / 100,
        defectsAmount: Math.round(defectsAmount * 100) / 100,
        value: countMode === 'positions' ? positionsCount : uniqueCount,
      });
    }
  } else {
    const startDt = parseIsoDate(startDate);
    const endDt = parseIsoDate(endDate);
    let curYear = startDt.getUTCFullYear();
    let curMonth = startDt.getUTCMonth();
    const endYear = endDt.getUTCFullYear();
    const endMonth = endDt.getUTCMonth();

    while (curYear < endYear || (curYear === endYear && curMonth <= endMonth)) {
      const mStartDt = new Date(Date.UTC(curYear, curMonth, 1));
      const mEndDt = new Date(Date.UTC(curYear, curMonth + 1, 0));
      const mStart = formatIsoDate(mStartDt);
      const rawMEnd = formatIsoDate(mEndDt);
      const mEnd = rawMEnd > endDate ? endDate : rawMEnd;
      const yearNum = mStartDt.getUTCFullYear();
      const monthIdx = mStartDt.getUTCMonth();
      const yyyyMm = `${yearNum}-${String(monthIdx + 1).padStart(2, '0')}`;

      let positionsCount = 0;
      let uniqueCount = 0;
      let defectsCount = 0;
      let ordersAmount = 0;
      let defectsAmount = 0;

      for (const day of periodDays) {
        if (day.date >= mStart && day.date <= mEnd) {
          positionsCount += day.positionCount;
          uniqueCount += day.uniqueOrderCount;
          defectsCount += day.defects.length;
          ordersAmount += day.orders.reduce((s, o) => s + (o.amount ?? 0), 0);
          defectsAmount += day.defects.reduce((s, d) => s + (d.amount ?? 0), 0);
        }
      }

      const axisLabel =
        period === 'halfYear'
          ? UK_MONTHS_SHORT_DOT[monthIdx]
          : `${UK_MONTHS_SHORT_3[monthIdx]} ${String(yearNum).slice(2)}`;

      buckets.push({
        key: yyyyMm,
        axisLabel,
        tooltipTitle: `${UK_MONTHS_NOMINATIVE[monthIdx]} ${yearNum}`,
        startDate: mStart,
        endDate: mEnd,
        positionsCount,
        uniqueCount,
        defectsCount,
        ordersAmount: Math.round(ordersAmount * 100) / 100,
        defectsAmount: Math.round(defectsAmount * 100) / 100,
        value: countMode === 'positions' ? positionsCount : uniqueCount,
      });

      curMonth += 1;
      if (curMonth > 11) {
        curMonth = 0;
        curYear += 1;
      }
    }
  }

  return {
    buckets,
    kpi: {
      totalClosed,
      previousPeriodDeltaPct,
      workingDaysCount,
      avgPerWorkingDay,
      peakDay,
      defectsTotal,
      defectsPct,
      ordersAmountTotal,
      ordersAmountAvgPerDay,
      defectsAmountTotal,
      defectsAmountAvgPerDay,
      periodStartDate: startDate,
      periodEndDate: endDate,
      subtitleRange: formatSubtitleRange(startDate, endDate),
    },
    periodDays,
    referenceEndDate,
    hasMissingTimestamps,
  };
}

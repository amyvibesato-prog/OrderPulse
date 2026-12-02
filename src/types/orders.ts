export interface OrderEntry {
  id: string;
  date: string;
  orderNumber: string;
  subIndex: string | null;
  rawTitle: string;
  client: string;
  time: string | null;
  networkPath: string | null;
  isDefect: boolean;
}

export interface ParseWarning {
  id: string;
  fileName: string;
  date: string;
  lineNumber: number | null;
  reason: string;
  rawLine: string | null;
}

export interface DayRecord {
  date: string;
  fileName: string;
  orders: OrderEntry[];
  defects: OrderEntry[];
  uniqueOrderCount: number;
  positionCount: number;
  warnings: ParseWarning[];
}

export type PeriodWindow = 'day' | 'week' | 'month' | 'quarter' | 'halfYear' | 'year';

export type CountMode = 'positions' | 'unique';

export type ListScope = 'period' | 'all';

export interface ChartBucket {
  key: string;
  axisLabel: string;
  tooltipTitle: string;
  startDate: string;
  endDate: string;
  positionsCount: number;
  uniqueCount: number;
  defectsCount: number;
  value: number;
  hour?: number;
  hasMissingTime?: boolean;
}

export interface KpiMetrics {
  totalClosed: number;
  previousPeriodDeltaPct: number | null;
  workingDaysCount: number;
  avgPerWorkingDay: number;
  peakDay: { count: number; date: string } | null;
  defectsTotal: number;
  defectsPct: number;
  periodStartDate: string;
  periodEndDate: string;
  subtitleRange: string;
}

export interface ToastMessage {
  id: string;
  text: string;
}

export interface OrderEntry {
  id: string;
  date: string;
  fileName?: string;
  lineNumber?: number;
  orderNumber: string;
  subIndex: string | null;
  rawTitle: string;
  client: string;
  time: string | null;
  networkPath: string | null;
  amount: number | null;
  note: string | null;
  extraPath: string | null;
  isDefect: boolean;
}

export type ParseWarningKind =
  | 'invalid_entry_format'
  | 'unknown_section'
  | 'section_typo';

export type WarningResolution = 'ignored' | 'accepted';

export type WarningOverridesMap = Record<string, WarningResolution>;

export interface ParseWarning {
  id: string;
  key: string;
  kind: ParseWarningKind;
  fileName: string;
  date: string;
  lineNumber: number | null;
  reason: string;
  rawLine: string | null;
  candidateEntries?: OrderEntry[];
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

export type WeekMode = 'rolling7' | 'calendar';

export type PeriodCalendarMode = 'rolling' | 'calendar';

export type WeekStartsOn = 'monday' | 'sunday';

export type TimeFormat = '24h' | '12h';

export interface ParserSectionRules {
  ordersHeaders: string[];
  defectsHeaders: string[];
  ignoredHeaders: string[];
}

export interface WorkFolderTemplate {
  id: string;
  name: string;
  withDateByDefault: boolean;
  folders: string[];
}

export interface AppSettings {
  weekMode: WeekMode;
  periodCalendarMode: PeriodCalendarMode;
  weekStartsOn: WeekStartsOn;
  timeFormat: TimeFormat;
  parserRules: ParserSectionRules;
  quickCaptureEnabled: boolean;
  autoCreateDailyTemplate: boolean;
  dailyTemplatePath: string;
  contextMenuEnabled: boolean;
  workFolderTemplates: WorkFolderTemplate[];
  lastWorkFolderTemplateId: string;
  openCreatedWorkFolder: boolean;
  showDefectsChart: boolean;
  showAmountChart: boolean;
  promptAmountOnCapture: boolean;
  promptCheckPathOnCapture: boolean;
}

export interface ChartBucket {
  key: string;
  axisLabel: string;
  tooltipTitle: string;
  startDate: string;
  endDate: string;
  positionsCount: number;
  uniqueCount: number;
  defectsCount: number;
  ordersAmount: number;
  defectsAmount: number;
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
  ordersAmountTotal: number;
  ordersAmountAvgPerDay: number;
  defectsAmountTotal: number;
  defectsAmountAvgPerDay: number;
  periodStartDate: string;
  periodEndDate: string;
  subtitleRange: string;
}

export interface ToastMessage {
  id: string;
  text: string;
}

export interface OrderTimerAttachment {
  orderId: string;
  orderCode: string;
  client: string;
  date: string;
  rawTitle: string;
}

export type OrderTimerStatus = 'running' | 'paused' | 'completed';

export interface OrderTimer {
  id: string;
  label: string;
  durationMs: number;
  remainingMs: number;
  endTime: number | null;
  status: OrderTimerStatus;
  createdAt: number;
  order?: OrderTimerAttachment;
}

export type OrderStopwatchStatus = 'running' | 'paused' | 'completed';

export interface OrderStopwatch {
  id: string;
  label: string;
  elapsedMs: number;
  startedAt: number | null;
  status: OrderStopwatchStatus;
  createdAt: number;
  completedAt: number | null;
  order?: OrderTimerAttachment;
}

import type {
  DayRecord,
  OrderEntry,
  ParseWarning,
  WarningOverridesMap,
  WarningResolution,
} from '../types/orders';

export const WARNING_OVERRIDES_STORAGE_KEY = 'orderpulse:warning-overrides:v1';

export function loadWarningOverrides(): WarningOverridesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(WARNING_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: WarningOverridesMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value === 'ignored' || value === 'accepted') {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveWarningOverrides(overrides: WarningOverridesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      WARNING_OVERRIDES_STORAGE_KEY,
      JSON.stringify(overrides)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface AppliedWarningOverridesResult {
  resolvedDays: DayRecord[];
  activeWarnings: ParseWarning[];
  ignoredWarnings: ParseWarning[];
  acceptedWarnings: ParseWarning[];
}

export function applyWarningOverrides(
  rawDays: DayRecord[],
  overrides: WarningOverridesMap
): AppliedWarningOverridesResult {
  const activeWarnings: ParseWarning[] = [];
  const ignoredWarnings: ParseWarning[] = [];
  const acceptedWarnings: ParseWarning[] = [];

  const resolvedDays = rawDays.map((day) => {
    if (day.warnings.length === 0) {
      return day;
    }

    const dayActiveWarnings: ParseWarning[] = [];
    const acceptedOrders: OrderEntry[] = [];
    const acceptedDefects: OrderEntry[] = [];

    for (const warning of day.warnings) {
      const resolution: WarningResolution | undefined = overrides[warning.key];
      if (resolution === 'ignored') {
        ignoredWarnings.push(warning);
        continue;
      }

      if (resolution === 'accepted') {
        acceptedWarnings.push(warning);
        if (warning.candidateEntries && warning.candidateEntries.length > 0) {
          for (const entry of warning.candidateEntries) {
            if (entry.isDefect) {
              acceptedDefects.push(entry);
            } else {
              acceptedOrders.push(entry);
            }
          }
        }
        continue;
      }

      dayActiveWarnings.push(warning);
      activeWarnings.push(warning);
    }

    if (acceptedOrders.length === 0 && acceptedDefects.length === 0) {
      if (dayActiveWarnings.length === day.warnings.length) {
        return day;
      }
      return {
        ...day,
        warnings: dayActiveWarnings,
      };
    }

    const existingOrderIds = new Set(day.orders.map((o) => o.id));
    const mergedOrders = [...day.orders];
    for (const entry of acceptedOrders) {
      if (!existingOrderIds.has(entry.id)) {
        existingOrderIds.add(entry.id);
        mergedOrders.push(entry);
      }
    }

    const existingDefectIds = new Set(day.defects.map((d) => d.id));
    const mergedDefects = [...day.defects];
    for (const entry of acceptedDefects) {
      if (!existingDefectIds.has(entry.id)) {
        existingDefectIds.add(entry.id);
        mergedDefects.push(entry);
      }
    }

    const uniqueOrderNumbers = new Set(mergedOrders.map((o) => o.orderNumber));

    return {
      ...day,
      orders: mergedOrders,
      defects: mergedDefects,
      positionCount: mergedOrders.length,
      uniqueOrderCount: uniqueOrderNumbers.size,
      warnings: dayActiveWarnings,
    };
  });

  return {
    resolvedDays,
    activeWarnings,
    ignoredWarnings,
    acceptedWarnings,
  };
}

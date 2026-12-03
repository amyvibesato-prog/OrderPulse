import type { AppSettings, ParserSectionRules } from '../types/orders';

export const SETTINGS_STORAGE_KEY = 'orderpulse:settings:v1';

export const DEFAULT_PARSER_SECTION_RULES: ParserSectionRules = {
  ordersHeaders: ['Замовлення', 'Закриті замовлення'],
  defectsHeaders: ['Брак'],
  ignoredHeaders: ['Обід'],
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  weekMode: 'rolling7',
  weekStartsOn: 'monday',
  timeFormat: '24h',
  parserRules: {
    ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
    defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
    ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
  },
  quickCaptureEnabled: true,
  autoCreateDailyTemplate: true,
  dailyTemplatePath: '',
  contextMenuEnabled: false,
};

function sanitizeHeaderList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const norm = trimmed.replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/__/g, '').trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    cleaned.push(trimmed);
  }
  return cleaned;
}

export function loadAppSettings(): AppSettings {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_APP_SETTINGS,
      parserRules: {
        ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
        defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
        ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
      },
    };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_APP_SETTINGS,
        parserRules: {
          ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
          defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
          ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
        },
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const rawRules = (parsed.parserRules ?? {}) as Partial<ParserSectionRules>;
    return {
      weekMode: parsed.weekMode === 'calendar' ? 'calendar' : 'rolling7',
      weekStartsOn: parsed.weekStartsOn === 'sunday' ? 'sunday' : 'monday',
      timeFormat: parsed.timeFormat === '12h' ? '12h' : '24h',
      parserRules: {
        ordersHeaders: sanitizeHeaderList(
          rawRules.ordersHeaders,
          DEFAULT_PARSER_SECTION_RULES.ordersHeaders
        ),
        defectsHeaders: sanitizeHeaderList(
          rawRules.defectsHeaders,
          DEFAULT_PARSER_SECTION_RULES.defectsHeaders
        ),
        ignoredHeaders: sanitizeHeaderList(
          rawRules.ignoredHeaders,
          DEFAULT_PARSER_SECTION_RULES.ignoredHeaders
        ),
      },
      quickCaptureEnabled:
        typeof parsed.quickCaptureEnabled === 'boolean'
          ? parsed.quickCaptureEnabled
          : DEFAULT_APP_SETTINGS.quickCaptureEnabled,
      autoCreateDailyTemplate:
        typeof parsed.autoCreateDailyTemplate === 'boolean'
          ? parsed.autoCreateDailyTemplate
          : DEFAULT_APP_SETTINGS.autoCreateDailyTemplate,
      dailyTemplatePath:
        typeof parsed.dailyTemplatePath === 'string'
          ? parsed.dailyTemplatePath.trim()
          : '',
      contextMenuEnabled:
        typeof parsed.contextMenuEnabled === 'boolean'
          ? parsed.contextMenuEnabled
          : false,
    };
  } catch {
    return {
      ...DEFAULT_APP_SETTINGS,
      parserRules: {
        ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
        defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
        ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
      },
    };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

import type {
  AppSettings,
  ParserSectionRules,
  WorkFolderTemplate,
} from '../types/orders';

export const SETTINGS_STORAGE_KEY = 'orderpulse:settings:v1';

export const DEFAULT_PARSER_SECTION_RULES: ParserSectionRules = {
  ordersHeaders: ['Замовлення', 'Закриті замовлення'],
  defectsHeaders: ['Брак'],
  ignoredHeaders: ['Обід'],
};

export const DEFAULT_WORK_FOLDERS: string[] = [
  'Затвердження',
  'Оригінали',
  'Робочі',
  'Друк',
];

export const DEFAULT_WORK_FOLDER_TEMPLATES: WorkFolderTemplate[] = [
  {
    id: 'default',
    name: 'Стандартний',
    withDateByDefault: true,
    folders: [...DEFAULT_WORK_FOLDERS],
  },
];

export function cloneDefaultWorkFolderTemplates(): WorkFolderTemplate[] {
  return DEFAULT_WORK_FOLDER_TEMPLATES.map((tpl) => ({
    ...tpl,
    folders: [...tpl.folders],
  }));
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  weekMode: 'rolling7',
  periodCalendarMode: 'rolling',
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
  workFolderTemplates: cloneDefaultWorkFolderTemplates(),
  lastWorkFolderTemplateId: 'default',
  openCreatedWorkFolder: false,
  showDefectsChart: true,
  showAmountChart: true,
  promptAmountOnCapture: true,
  promptCheckPathOnCapture: true,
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

function sanitizeWorkFolderTemplates(
  value: unknown,
  legacyList?: unknown
): WorkFolderTemplate[] {
  if (Array.isArray(value)) {
    const seenIds = new Set<string>();
    const result: WorkFolderTemplate[] = [];
    for (const raw of value) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Partial<WorkFolderTemplate>;
      const id =
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim()
          : `tpl-${result.length + 1}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const name =
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : `Шаблон ${result.length + 1}`;
      const folders = sanitizeHeaderList(rec.folders, []);
      result.push({
        id,
        name,
        withDateByDefault:
          typeof rec.withDateByDefault === 'boolean' ? rec.withDateByDefault : true,
        folders,
      });
    }
    if (result.length > 0) return result;
  }

  if (Array.isArray(legacyList)) {
    const folders = sanitizeHeaderList(legacyList, DEFAULT_WORK_FOLDERS);
    return [
      {
        id: 'default',
        name: 'Стандартний',
        withDateByDefault: true,
        folders,
      },
    ];
  }

  return cloneDefaultWorkFolderTemplates();
}

export function loadAppSettings(): AppSettings {
  const buildDefaults = (): AppSettings => ({
    ...DEFAULT_APP_SETTINGS,
    parserRules: {
      ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
      defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
      ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
    },
    workFolderTemplates: cloneDefaultWorkFolderTemplates(),
  });

  if (typeof window === 'undefined') {
    return buildDefaults();
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return buildDefaults();
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings> & {
      workFoldersList?: unknown;
    };
    const rawRules = (parsed.parserRules ?? {}) as Partial<ParserSectionRules>;
    const templates = sanitizeWorkFolderTemplates(
      parsed.workFolderTemplates,
      parsed.workFoldersList
    );
    const lastId =
      typeof parsed.lastWorkFolderTemplateId === 'string' &&
      templates.some((t) => t.id === parsed.lastWorkFolderTemplateId)
        ? parsed.lastWorkFolderTemplateId
        : templates[0].id;

    return {
      weekMode: parsed.weekMode === 'calendar' ? 'calendar' : 'rolling7',
      periodCalendarMode:
        parsed.periodCalendarMode === 'calendar' ? 'calendar' : 'rolling',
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
      workFolderTemplates: templates,
      lastWorkFolderTemplateId: lastId,
      openCreatedWorkFolder: Boolean(parsed.openCreatedWorkFolder),
      showDefectsChart:
        typeof parsed.showDefectsChart === 'boolean'
          ? parsed.showDefectsChart
          : DEFAULT_APP_SETTINGS.showDefectsChart,
      showAmountChart:
        typeof parsed.showAmountChart === 'boolean'
          ? parsed.showAmountChart
          : DEFAULT_APP_SETTINGS.showAmountChart,
      promptAmountOnCapture:
        typeof parsed.promptAmountOnCapture === 'boolean'
          ? parsed.promptAmountOnCapture
          : DEFAULT_APP_SETTINGS.promptAmountOnCapture,
      promptCheckPathOnCapture:
        typeof parsed.promptCheckPathOnCapture === 'boolean'
          ? parsed.promptCheckPathOnCapture
          : DEFAULT_APP_SETTINGS.promptCheckPathOnCapture,
    };
  } catch {
    return buildDefaults();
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

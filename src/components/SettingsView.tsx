import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  Keyboard,
  MousePointerClick,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { UpdaterState } from '../types/desktopBridge';
import type {
  AppSettings,
  ParserSectionRules,
  PeriodCalendarMode,
  TimeFormat,
  WeekMode,
  WeekStartsOn,
  WorkFolderTemplate,
} from '../types/orders';
import {
  cloneDefaultWorkFolderTemplates,
  DEFAULT_APP_SETTINGS,
  DEFAULT_PARSER_SECTION_RULES,
} from '../utils/settingsStore';

interface SettingsViewProps {
  settings: AppSettings;
  sourceLabel: string;
  updaterState: UpdaterState | null;
  onChange: (next: AppSettings) => void;
  onBack: () => void;
  onPickFolder: () => void;
  onNotify: (message: string) => void;
  onCheckUpdates?: () => void;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  onEnsureTodayTemplate?: () => void;
  onPickDailyTemplate?: () => void;
  onClearDailyTemplate?: () => void;
  onToggleContextMenu?: (enabled: boolean) => void;
  onCreateWorkFolders?: () => void;
}

interface RuleGroupEditorProps {
  title: string;
  description: string;
  dotColor: string;
  chipClassName: string;
  placeholder: string;
  items: string[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}

function RuleGroupEditor({
  title,
  description,
  dotColor,
  chipClassName,
  placeholder,
  items,
  onAdd,
  onRemove,
}: RuleGroupEditorProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setDraft('');
  };

  return (
    <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] p-4 space-y-3">
      <div>
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: dotColor }}
          />
          <h3 className="text-[13px] font-semibold text-[#F4F4F5]">{title}</h3>
          <span className="text-[11px] font-mono-tabular text-[#6B7280]">
            ({items.length})
          </span>
        </div>
        <p className="mt-1 text-[11.5px] text-[#8E95A5] leading-snug">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 min-h-[28px]">
        {items.length === 0 ? (
          <span className="text-[11.5px] text-[#6B7280] italic py-0.5">
            Список порожній
          </span>
        ) : (
          items.map((item) => (
            <span
              key={item}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[12px] font-mono border ${chipClassName}`}
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => onRemove(item)}
                title={`Видалити «${item}»`}
                aria-label={`Видалити ${item}`}
                className="opacity-70 hover:opacity-100 transition-opacity focus-visible:outline-none"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none transition-colors"
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!draft.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#151820] border border-[#262B38] text-[#F4F4F5] hover:border-[#06B6D4]/50 hover:bg-[#1B1F2A] disabled:opacity-40 disabled:pointer-events-none transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-[#06B6D4]" />
          <span>Додати</span>
        </button>
      </div>
    </div>
  );
}

function normalizeForCompare(raw: string): string {
  return raw
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .trim()
    .toLowerCase();
}

export function SettingsView({
  settings,
  sourceLabel,
  updaterState,
  onChange,
  onBack,
  onPickFolder,
  onNotify,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onEnsureTodayTemplate,
  onPickDailyTemplate,
  onClearDailyTemplate,
  onToggleContextMenu,
  onCreateWorkFolders,
}: SettingsViewProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        target.blur();
        return;
      }
      e.preventDefault();
      onBack();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const setWeekMode = (weekMode: WeekMode) => {
    onChange({ ...settings, weekMode });
  };

  const setPeriodCalendarMode = (periodCalendarMode: PeriodCalendarMode) => {
    onChange({ ...settings, periodCalendarMode });
  };

  const setWeekStartsOn = (weekStartsOn: WeekStartsOn) => {
    onChange({ ...settings, weekStartsOn });
  };

  const setTimeFormat = (timeFormat: TimeFormat) => {
    onChange({ ...settings, timeFormat });
  };

  const updateParserRuleList = (
    field: keyof ParserSectionRules,
    nextList: string[]
  ) => {
    onChange({
      ...settings,
      parserRules: {
        ...settings.parserRules,
        [field]: nextList,
      },
    });
  };

  const handleAddRule = (field: keyof ParserSectionRules, rawValue: string) => {
    const cleaned = rawValue.trim();
    const norm = normalizeForCompare(cleaned);
    if (!norm) return;
    const current = settings.parserRules[field];
    if (current.some((item) => normalizeForCompare(item) === norm)) {
      onNotify('Такий заголовок уже є у списку');
      return;
    }
    updateParserRuleList(field, [...current, cleaned]);
  };

  const handleRemoveRule = (field: keyof ParserSectionRules, value: string) => {
    const current = settings.parserRules[field];
    updateParserRuleList(
      field,
      current.filter((item) => item !== value)
    );
  };

  const handleResetParserRules = () => {
    onChange({
      ...settings,
      parserRules: {
        ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
        defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
        ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
      },
    });
    onNotify('Правила парсера скинуто за замовчуванням');
  };

  const [editingTemplateId, setEditingTemplateId] = useState<string>(
    () => settings.lastWorkFolderTemplateId || settings.workFolderTemplates[0]?.id || 'default'
  );

  const activeWorkTemplate: WorkFolderTemplate =
    settings.workFolderTemplates.find((t) => t.id === editingTemplateId) ??
    settings.workFolderTemplates[0] ?? {
      id: 'default',
      name: 'Стандартний',
      withDateByDefault: true,
      folders: [],
    };

  const updateWorkTemplate = (
    id: string,
    updater: (tpl: WorkFolderTemplate) => WorkFolderTemplate
  ) => {
    onChange({
      ...settings,
      workFolderTemplates: settings.workFolderTemplates.map((tpl) =>
        tpl.id === id ? updater(tpl) : tpl
      ),
    });
  };

  const handleCreateWorkTemplate = () => {
    const nextIdx = settings.workFolderTemplates.length + 1;
    const newTpl: WorkFolderTemplate = {
      id: `tpl-${Date.now().toString(36)}`,
      name: `Шаблон ${nextIdx}`,
      withDateByDefault: true,
      folders: ['Робочі', 'Друк'],
    };
    onChange({
      ...settings,
      workFolderTemplates: [...settings.workFolderTemplates, newTpl],
      lastWorkFolderTemplateId: newTpl.id,
    });
    setEditingTemplateId(newTpl.id);
    onNotify(`Створено «${newTpl.name}»`);
  };

  const handleDeleteWorkTemplate = (id: string) => {
    if (settings.workFolderTemplates.length <= 1) return;
    const remaining = settings.workFolderTemplates.filter((t) => t.id !== id);
    const nextActive = remaining[0];
    onChange({
      ...settings,
      workFolderTemplates: remaining,
      lastWorkFolderTemplateId:
        settings.lastWorkFolderTemplateId === id
          ? nextActive.id
          : settings.lastWorkFolderTemplateId,
    });
    setEditingTemplateId(nextActive.id);
    onNotify('Шаблон видалено');
  };

  const handleResetAll = () => {
    const defaultTemplates = cloneDefaultWorkFolderTemplates();
    onChange({
      ...DEFAULT_APP_SETTINGS,
      parserRules: {
        ordersHeaders: [...DEFAULT_PARSER_SECTION_RULES.ordersHeaders],
        defectsHeaders: [...DEFAULT_PARSER_SECTION_RULES.defectsHeaders],
        ignoredHeaders: [...DEFAULT_PARSER_SECTION_RULES.ignoredHeaders],
      },
      workFolderTemplates: defaultTemplates,
      lastWorkFolderTemplateId: defaultTemplates[0].id,
    });
    setEditingTemplateId(defaultTemplates[0].id);
    onNotify('Усі налаштування скинуто за замовчуванням');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Fixed sticky top bar */}
      <div className="shrink-0 bg-[#050505] border-b border-[#181B23]">
        <div className="max-w-[920px] w-full mx-auto px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0E1014] border border-[#1E212B] text-[12.5px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#06B6D4]/50 hover:bg-[#151820] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>Назад</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-[#06B6D4] shrink-0" />
              <h1 className="text-[17px] font-semibold text-[#F4F4F5] truncate">
                Налаштування
              </h1>
              <span className="px-1.5 py-0.5 rounded bg-[#0E1014] border border-[#1E212B] text-[11px] font-mono-tabular text-[#6B7280]">
                v1.11.0
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[12px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Скинути все</span>
          </button>
        </div>
      </div>

      {/* Scrollable settings body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <div className="max-w-[920px] w-full mx-auto px-5 py-5 space-y-5">

        {/* Section 1: General Display & Calendar Settings */}
        <section className="bg-[#0E1014] border border-[#1E212B] rounded-[10px] p-5 space-y-5">
          <div className="border-b border-[#181B23] pb-3">
            <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
              Загальні налаштування
            </h2>
            <p className="mt-0.5 text-[12px] text-[#8E95A5]">
              Папка даних, формат періодів аналітики та відображення часу. Зберігаються автоматично.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <Folder className="w-4 h-4 text-[#D97706] shrink-0" />
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-[#F4F4F5]">
                  Папка з нотатками замовлень
                </div>
                <div className="text-[11.5px] font-mono text-[#8E95A5] truncate">
                  {sourceLabel}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onPickFolder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors shrink-0"
            >
              <Folder className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>
                {sourceLabel === 'Папку не обрано' ? 'Обрати папку' : 'Змінити папку'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Тиждень */}
            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Період «Тиждень»
              </span>
              <div
                role="group"
                aria-label="Режим підрахунку тижня"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setWeekMode('rolling7')}
                  aria-pressed={settings.weekMode === 'rolling7'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.weekMode === 'rolling7'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  7 останніх днів
                </button>
                <button
                  type="button"
                  onClick={() => setWeekMode('calendar')}
                  aria-pressed={settings.weekMode === 'calendar'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.weekMode === 'calendar'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Календарний
                </button>
              </div>
            </div>

            {/* 2. Місяць, 3 міс, Пів року, Рік */}
            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Місяць, 3 міс, Пів року, Рік
              </span>
              <div
                role="group"
                aria-label="Режим підрахунку місяця та довших періодів"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setPeriodCalendarMode('rolling')}
                  aria-pressed={settings.periodCalendarMode === 'rolling'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.periodCalendarMode === 'rolling'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Ковзний (30 дн / 12 міс)
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodCalendarMode('calendar')}
                  aria-pressed={settings.periodCalendarMode === 'calendar'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.periodCalendarMode === 'calendar'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  По календарю
                </button>
              </div>
            </div>

            {/* 3. День початку тижня */}
            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                День початку тижня
              </span>
              <div
                role="group"
                aria-label="День початку тижня"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setWeekStartsOn('monday')}
                  aria-pressed={settings.weekStartsOn === 'monday'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.weekStartsOn === 'monday'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Понеділок
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStartsOn('sunday')}
                  aria-pressed={settings.weekStartsOn === 'sunday'}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.weekStartsOn === 'sunday'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Неділя
                </button>
              </div>
            </div>

            {/* 4. Режим годин */}
            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">
                Режим годин
              </span>
              <div
                role="group"
                aria-label="Режим відображення часу"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => setTimeFormat('24h')}
                  aria-pressed={settings.timeFormat === '24h'}
                  className={`px-3 py-1.5 text-[12px] font-medium font-mono-tabular rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.timeFormat === '24h'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  24 год (14:30)
                </button>
                <button
                  type="button"
                  onClick={() => setTimeFormat('12h')}
                  aria-pressed={settings.timeFormat === '12h'}
                  className={`px-3 py-1.5 text-[12px] font-medium font-mono-tabular rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                    settings.timeFormat === '12h'
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  12 год (2:30 PM)
                </button>
              </div>
            </div>

            {/* 5. Векторний графік браку */}
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#F4F4F5]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                <span>Векторний графік браку</span>
              </span>
              <div
                role="group"
                aria-label="Відображення графіка браку"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, showDefectsChart: true })}
                  aria-pressed={settings.showDefectsChart}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F59E0B] ${
                    settings.showDefectsChart
                      ? 'bg-[rgba(245,158,11,0.14)] text-[#F4F4F5] border border-[rgba(245,158,11,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, showDefectsChart: false })}
                  aria-pressed={!settings.showDefectsChart}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F59E0B] ${
                    !settings.showDefectsChart
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>

            {/* 6. Векторний графік суми */}
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#F4F4F5]">
                <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                <span>Векторний графік суми (₴)</span>
              </span>
              <div
                role="group"
                aria-label="Відображення графіка суми"
                className="grid grid-cols-2 bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, showAmountChart: true })}
                  aria-pressed={settings.showAmountChart}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] ${
                    settings.showAmountChart
                      ? 'bg-[rgba(16,185,129,0.14)] text-[#F4F4F5] border border-[rgba(16,185,129,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, showAmountChart: false })}
                  aria-pressed={!settings.showAmountChart}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-[6px] text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] ${
                    !settings.showAmountChart
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Obsidian Automation (Hotkeys + Daily Template) */}
        <section className="bg-[#0E1014] border border-[#1E212B] rounded-[10px] p-5 space-y-4">
          <div className="border-b border-[#181B23] pb-3">
            <div className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[#06B6D4] shrink-0" />
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                Автоматизація
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-[#8E95A5]">
              Швидке додавання замовлень і браку з Провідника, створення робочих папок та автошаблон щоденної нотатки.
            </p>
          </div>

          <div className="space-y-3">
            {/* Toggle 1: Quick Capture Hotkeys */}
            <div className="flex items-center justify-between gap-4 bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 flex-wrap">
              <div className="min-w-0 space-y-1">
                <div className="text-[13px] font-medium text-[#F4F4F5]">
                  Швидке додавання з Провідника (гарячі клавіші)
                </div>
                <div className="flex items-center gap-3 flex-wrap text-[11.5px] text-[#8E95A5]">
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-[#151820] border border-[#262B38] font-mono text-[11px] text-[#06B6D4]">
                      Ctrl + Alt + M
                    </kbd>{' '}
                    — у Замовлення
                  </span>
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-[#151820] border border-[#262B38] font-mono text-[11px] text-[#F59E0B]">
                      Ctrl + Alt + B
                    </kbd>{' '}
                    — у Брак
                  </span>
                </div>
              </div>

              <div
                role="group"
                aria-label="Швидке додавання з Провідника"
                className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, quickCaptureEnabled: true })
                  }
                  aria-pressed={settings.quickCaptureEnabled}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    settings.quickCaptureEnabled
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, quickCaptureEnabled: false })
                  }
                  aria-pressed={!settings.quickCaptureEnabled}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    !settings.quickCaptureEnabled
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>

            {/* Toggle 1b: Prompt for amount on quick capture */}
            <div className="flex items-center justify-between gap-4 bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 flex-wrap">
              <div className="min-w-0 space-y-1">
                <div className="text-[13px] font-medium text-[#F4F4F5]">
                  Запитувати суму при додаванні замовлення / браку
                </div>
                <p className="text-[11.5px] text-[#8E95A5] leading-snug">
                  Показувати окремий крок для вводу суми (₴) у вікні швидкого додавання. Якщо вимкнено — записи додаються одразу без вікна сум.
                </p>
              </div>

              <div
                role="group"
                aria-label="Запитувати суму при додаванні"
                className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, promptAmountOnCapture: true })
                  }
                  aria-pressed={settings.promptAmountOnCapture}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    settings.promptAmountOnCapture
                      ? 'bg-[rgba(16,185,129,0.14)] text-[#F4F4F5] border border-[rgba(16,185,129,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, promptAmountOnCapture: false })
                  }
                  aria-pressed={!settings.promptAmountOnCapture}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    !settings.promptAmountOnCapture
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>

            {/* Toggle 1c: Prompt for verification/check path on quick capture */}
            <div className="flex items-center justify-between gap-4 bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 flex-wrap">
              <div className="min-w-0 space-y-1">
                <div className="text-[13px] font-medium text-[#F4F4F5]">
                  Запитувати шлях перевірки при додаванні замовлення / браку
                </div>
                <p className="text-[11.5px] text-[#8E95A5] leading-snug">
                  Показувати крок вибору шляху перевірки з автоматичним підхопленням виділеної папки в Провіднику (записується як додатковий шлях).
                </p>
              </div>

              <div
                role="group"
                aria-label="Запитувати шлях перевірки при додаванні"
                className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, promptCheckPathOnCapture: true })
                  }
                  aria-pressed={settings.promptCheckPathOnCapture}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    settings.promptCheckPathOnCapture
                      ? 'bg-[rgba(167,139,250,0.16)] text-[#F4F4F5] border border-[rgba(167,139,250,0.4)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, promptCheckPathOnCapture: false })
                  }
                  aria-pressed={!settings.promptCheckPathOnCapture}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                    !settings.promptCheckPathOnCapture
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>

            {/* Toggle 2: Windows Explorer Right-Click Context Menu (ПКМ) */}
            <div className="flex items-center justify-between gap-4 bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 flex-wrap">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#F4F4F5]">
                  <MousePointerClick className="w-3.5 h-3.5 text-[#06B6D4] shrink-0" />
                  <span>Контекстне меню ПКМ на папці у Провіднику</span>
                </div>
                <p className="text-[11.5px] text-[#8E95A5] leading-snug">
                  Додає пункти <span className="text-[#D4D4D8]">«Додати в Замовлення»</span>,{' '}
                  <span className="text-[#D4D4D8]">«Додати в Брак»</span> та{' '}
                  <span className="text-[#D4D4D8]">«Створити робочі папки»</span> у меню правої кнопки миші (без прав адміністратора).
                </p>
              </div>

              <div
                role="group"
                aria-label="Контекстне меню ПКМ на папці"
                className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  disabled={!onToggleContextMenu}
                  onClick={() => onToggleContextMenu?.(true)}
                  aria-pressed={settings.contextMenuEnabled}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors disabled:opacity-40 ${
                    settings.contextMenuEnabled
                      ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Увімкнено
                </button>
                <button
                  type="button"
                  disabled={!onToggleContextMenu}
                  onClick={() => onToggleContextMenu?.(false)}
                  aria-pressed={!settings.contextMenuEnabled}
                  className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors disabled:opacity-40 ${
                    !settings.contextMenuEnabled
                      ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                      : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                  }`}
                >
                  Вимкнено
                </button>
              </div>
            </div>

            {/* Toggle 3: Auto-create daily template + Template file picker */}
            <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] px-4 py-3 space-y-3">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="min-w-0 space-y-1">
                  <div className="text-[13px] font-medium text-[#F4F4F5]">
                    Автостворення шаблону за сьогодні
                  </div>
                  <p className="text-[11.5px] text-[#8E95A5] leading-snug">
                    Якщо файлу за поточну дату ще немає, OrderPulse створить його за обраним шаблоном.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {onEnsureTodayTemplate && (
                    <button
                      type="button"
                      onClick={onEnsureTodayTemplate}
                      title="Перевірити та створити сьогоднішній файл зараз"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#151820] border border-[#262B38] text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#06B6D4]/50 transition-colors"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-[#06B6D4]" />
                      <span>Створити зараз</span>
                    </button>
                  )}

                  <div
                    role="group"
                    aria-label="Автостворення шаблону за сьогодні"
                    className="inline-flex items-center bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...settings, autoCreateDailyTemplate: true })
                      }
                      aria-pressed={settings.autoCreateDailyTemplate}
                      className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                        settings.autoCreateDailyTemplate
                          ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                          : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                      }`}
                    >
                      Увімкнено
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...settings, autoCreateDailyTemplate: false })
                      }
                      aria-pressed={!settings.autoCreateDailyTemplate}
                      className={`px-3 py-1 text-[12px] font-medium rounded-[6px] transition-colors ${
                        !settings.autoCreateDailyTemplate
                          ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                          : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                      }`}
                    >
                      Вимкнено
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#181B23] flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[#8E95A5] shrink-0" />
                  <span className="text-[12px] text-[#8E95A5] shrink-0">
                    Файл шаблону:
                  </span>
                  <span
                    title={settings.dailyTemplatePath || 'Вбудований стандартний шаблон'}
                    className="text-[12px] font-mono text-[#F4F4F5] truncate max-w-[340px]"
                  >
                    {settings.dailyTemplatePath
                      ? settings.dailyTemplatePath.split(/[\\/]/).pop()
                      : 'Стандартний вбудований'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onPickDailyTemplate && (
                    <button
                      type="button"
                      onClick={onPickDailyTemplate}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium bg-[#151820] border border-[#262B38] text-[#F4F4F5] hover:border-[#06B6D4]/50 transition-colors"
                    >
                      <span>Обрати .md шаблон</span>
                    </button>
                  )}
                  {settings.dailyTemplatePath && onClearDailyTemplate && (
                    <button
                      type="button"
                      onClick={onClearDailyTemplate}
                      title="Повернути стандартний вбудований шаблон"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
                    >
                      <X className="w-3 h-3" />
                      <span>Скинути</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Work folder templates manager */}
            <div className="bg-[#090A0D] border border-[#181B23] rounded-[8px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#F4F4F5]">
                    Шаблони груп робочих папок (ПКМ)
                  </h3>
                  <p className="mt-0.5 text-[11.5px] text-[#8E95A5]">
                    Створюйте власні набори папок. Підтримується вкладеність через <code className="text-[#D4D4D8]">/</code> (напр. <code className="text-[#D4D4D8]">Друк/Готові</code>).
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {onCreateWorkFolders && (
                    <button
                      type="button"
                      onClick={onCreateWorkFolders}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors"
                    >
                      <Folder className="w-3 h-3 text-[#06B6D4]" />
                      <span>Створити папки...</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCreateWorkTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium bg-[#151820] border border-[#262B38] text-[#F4F4F5] hover:border-[#06B6D4]/50 transition-colors"
                  >
                    <Plus className="w-3 h-3 text-[#06B6D4]" />
                    <span>Новий шаблон</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const defaults = cloneDefaultWorkFolderTemplates();
                      onChange({
                        ...settings,
                        workFolderTemplates: defaults,
                        lastWorkFolderTemplateId: defaults[0].id,
                      });
                      setEditingTemplateId(defaults[0].id);
                      onNotify('Шаблони робочих папок скинуто за замовчуванням');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#0E1014] hover:text-[#F4F4F5] transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Стандартні</span>
                  </button>
                </div>
              </div>

              {/* Template selector tabs */}
              <div className="flex flex-wrap gap-1.5">
                {settings.workFolderTemplates.map((tpl) => {
                  const active = tpl.id === activeWorkTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setEditingTemplateId(tpl.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[12px] font-medium border transition-colors ${
                        active
                          ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border-[rgba(6,182,212,0.38)]'
                          : 'bg-[#0E1014] text-[#8E95A5] border-[#1E212B] hover:text-[#F4F4F5]'
                      }`}
                    >
                      <span>{tpl.name}</span>
                      <span className="font-mono-tabular text-[10.5px] opacity-75">
                        ({tpl.folders.length})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active template settings */}
              <div className="bg-[#0E1014] border border-[#1E212B] rounded-[8px] p-3.5 space-y-3">
                <div className="flex items-end justify-between gap-3 flex-wrap">
                  <div className="flex-1 min-w-[180px] space-y-1">
                    <label
                      htmlFor="work-template-name"
                      className="text-[11.5px] text-[#8E95A5]"
                    >
                      Назва шаблону
                    </label>
                    <input
                      id="work-template-name"
                      type="text"
                      value={activeWorkTemplate.name}
                      onChange={(e) =>
                        updateWorkTemplate(activeWorkTemplate.id, (tpl) => ({
                          ...tpl,
                          name: e.target.value,
                        }))
                      }
                      placeholder="Назва шаблону..."
                      className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] px-3 py-1.5 text-[12.5px] text-[#F4F4F5] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 shrink-0">
                    <span className="block text-[11.5px] text-[#8E95A5]">
                      Режим за замовчуванням
                    </span>
                    <div className="inline-flex items-center bg-[#090A0D] border border-[#1E212B] rounded-[7px] p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateWorkTemplate(activeWorkTemplate.id, (tpl) => ({
                            ...tpl,
                            withDateByDefault: true,
                          }))
                        }
                        className={`px-2.5 py-1 text-[11.5px] font-medium rounded-[5px] transition-colors ${
                          activeWorkTemplate.withDateByDefault
                            ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                            : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                        }`}
                      >
                        З датою
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateWorkTemplate(activeWorkTemplate.id, (tpl) => ({
                            ...tpl,
                            withDateByDefault: false,
                          }))
                        }
                        className={`px-2.5 py-1 text-[11.5px] font-medium rounded-[5px] transition-colors ${
                          !activeWorkTemplate.withDateByDefault
                            ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                            : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
                        }`}
                      >
                        Без дати
                      </button>
                    </div>
                  </div>

                  {settings.workFolderTemplates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteWorkTemplate(activeWorkTemplate.id)}
                      title="Видалити цей шаблон"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium text-[#D97706] border border-[#D97706]/35 bg-[#D97706]/10 hover:bg-[#D97706]/20 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Видалити</span>
                    </button>
                  )}
                </div>

                <RuleGroupEditor
                  title="Підпапки шаблону"
                  description="Назви папок або шляхи через / (напр. Друк/Готові)."
                  dotColor="#06B6D4"
                  chipClassName="bg-[#151820] border-[#262B38] text-[#F4F4F5]"
                  placeholder="Додати підпапку (напр. Друк/Готові)..."
                  items={activeWorkTemplate.folders}
                  onAdd={(val) => {
                    const clean = val.trim();
                    if (!clean) return;
                    if (
                      activeWorkTemplate.folders.some(
                        (x) => x.toLowerCase() === clean.toLowerCase()
                      )
                    ) {
                      onNotify('Така підпапка вже є у шаблоні');
                      return;
                    }
                    updateWorkTemplate(activeWorkTemplate.id, (tpl) => ({
                      ...tpl,
                      folders: [...tpl.folders, clean],
                    }));
                  }}
                  onRemove={(val) =>
                    updateWorkTemplate(activeWorkTemplate.id, (tpl) => ({
                      ...tpl,
                      folders: tpl.folders.filter((x) => x !== val),
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Parser Section Rules */}
        <section className="bg-[#0E1014] border border-[#1E212B] rounded-[10px] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-[#181B23] pb-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#06B6D4] shrink-0" />
                <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                  Логіка підбору записів (Парсер)
                </h2>
              </div>
              <p className="mt-0.5 text-[12px] text-[#8E95A5] leading-snug">
                Вкажіть заголовки секцій у .md-файлах Obsidian (можна писати як{' '}
                <code className="text-[#D4D4D8] bg-[#151820] px-1 py-0.5 rounded text-[11px]">
                  Замовлення
                </code>{' '}
                або{' '}
                <code className="text-[#D4D4D8] bg-[#151820] px-1 py-0.5 rounded text-[11px]">
                  #### Замовлення
                </code>
                ). Регістр і жирне виділення ігноруються, зміни застосовуються миттєво.
              </p>
            </div>

            <button
              type="button"
              onClick={handleResetParserRules}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium text-[#8E95A5] border border-[#1E212B] bg-[#090A0D] hover:text-[#F4F4F5] hover:bg-[#151820] transition-colors shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Стандартні правила</span>
            </button>
          </div>

          <div className="space-y-3">
            <RuleGroupEditor
              title="Блоки замовлень"
              description="Заголовки ####, під якими всі записи ##### рахуються як закриті замовлення."
              dotColor="#06B6D4"
              chipClassName="bg-[rgba(6,182,212,0.12)] border-[rgba(6,182,212,0.35)] text-[#F4F4F5]"
              placeholder="Додати заголовок блоку замовлень (напр. Заказний)..."
              items={settings.parserRules.ordersHeaders}
              onAdd={(val) => handleAddRule('ordersHeaders', val)}
              onRemove={(val) => handleRemoveRule('ordersHeaders', val)}
            />

            <RuleGroupEditor
              title="Блоки браку"
              description="Заголовки ####, під якими всі записи ##### потрапляють у брак та помаранчеву криву."
              dotColor="#F59E0B"
              chipClassName="bg-[rgba(245,158,11,0.12)] border-[rgba(245,158,11,0.38)] text-[#FBBF24]"
              placeholder="Додати заголовок блоку браку (напр. Переробка)..."
              items={settings.parserRules.defectsHeaders}
              onAdd={(val) => handleAddRule('defectsHeaders', val)}
              onRemove={(val) => handleRemoveRule('defectsHeaders', val)}
            />

            <RuleGroupEditor
              title="Блоки, що ігноруються"
              description="Заголовки #### або ##### (напр. Обід), після яких усі рядки до наступної секції повністю пропускаються."
              dotColor="#8E95A5"
              chipClassName="bg-[#151820] border-[#262B38] text-[#D4D4D8]"
              placeholder="Додати ігнорований блок (напр. Перерва)..."
              items={settings.parserRules.ignoredHeaders}
              onAdd={(val) => handleAddRule('ignoredHeaders', val)}
              onRemove={(val) => handleRemoveRule('ignoredHeaders', val)}
            />
          </div>
        </section>

        {/* Section 3: App Updates (Electron Auto-Updater) */}
        <section className="bg-[#0E1014] border border-[#1E212B] rounded-[10px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[#06B6D4] shrink-0" />
                <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                  Оновлення програми
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-[#090A0D] border border-[#1E212B] text-[11px] font-mono-tabular text-[#8E95A5]">
                  v{updaterState?.currentVersion ?? '1.7.0'}
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[#8E95A5]">
                {!updaterState || updaterState.status === 'unsupported'
                  ? 'Автооновлення доступне у встановленій Windows-версії (.exe) через GitHub Releases.'
                  : updaterState.status === 'checking'
                    ? 'Перевіряємо наявність нової версії на GitHub...'
                    : updaterState.status === 'available'
                      ? `Доступна нова версія v${updaterState.availableVersion}. Можна завантажити у фоні.`
                      : updaterState.status === 'downloading'
                        ? `Завантаження оновлення v${updaterState.availableVersion ?? ''} — ${updaterState.progress ?? 0}%`
                        : updaterState.status === 'downloaded'
                          ? `Оновлення v${updaterState.availableVersion} завантажено й готове до встановлення.`
                          : updaterState.status === 'not-available'
                            ? 'Встановлено найновішу версію OrderPulse.'
                            : updaterState.status === 'error'
                              ? `Помилка: ${updaterState.error || 'не вдалося перевірити оновлення'}`
                              : 'Необов’язкові оновлення з GitHub Releases (завантажуються лише за вашим запитом).'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {updaterState?.status === 'available' && onDownloadUpdate && (
                <button
                  type="button"
                  onClick={onDownloadUpdate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(6,182,212,0.16)] border border-[rgba(6,182,212,0.4)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.24)] transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#06B6D4]" />
                  <span>Завантажити v{updaterState.availableVersion}</span>
                </button>
              )}

              {updaterState?.status === 'downloaded' && onInstallUpdate && (
                <button
                  type="button"
                  onClick={onInstallUpdate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981]/25 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Встановити та перезапустити</span>
                </button>
              )}

              {onCheckUpdates &&
                updaterState &&
                updaterState.status !== 'unsupported' &&
                updaterState.status !== 'downloading' &&
                updaterState.status !== 'downloaded' && (
                  <button
                    type="button"
                    disabled={updaterState.status === 'checking'}
                    onClick={onCheckUpdates}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#151820] border border-[#262B38] text-[#F4F4F5] hover:border-[#06B6D4]/50 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        updaterState.status === 'checking' ? 'animate-spin text-[#06B6D4]' : ''
                      }`}
                    />
                    <span>Перевірити оновлення</span>
                  </button>
                )}
            </div>
          </div>

          {updaterState?.status === 'downloading' && (
            <div className="w-full h-1.5 bg-[#090A0D] border border-[#181B23] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#06B6D4] transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(0, updaterState.progress ?? 0))}%` }}
              />
            </div>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Clock, Copy, Folder, FolderOpen, Search, StickyNote, Timer, X } from 'lucide-react';
import type { OrderEntryMutation } from '../types/desktopBridge';
import type {
  ChartBucket,
  CountMode,
  DayRecord,
  ListScope,
  OrderEntry,
  OrderStopwatch,
  OrderTimer,
  TimeFormat,
} from '../types/orders';
import {
  formatStopwatchDuration,
  getStopwatchElapsedMs,
} from '../utils/stopwatchesStore';
import { formatTimerDuration, getTimerRemainingMs } from '../utils/timersStore';
import {
  formatDateUk,
  formatHourAxisLabel,
  formatRelativeDayLabel,
  formatShortDateUk,
  formatTimeDisplay,
} from '../utils/analytics';
import {
  formatCurrencyUah,
  formatOrderCode,
  formatPluralUk,
} from '../utils/ordersParser';
import {
  EntryActionModal,
  EntryContextMenu,
  type EntryContextMenuState,
  type EntryDialogMode,
  type EntryDialogState,
} from './EntryContextMenuModals';

interface OrdersListPanelProps {
  allDays: DayRecord[];
  periodDays: DayRecord[];
  referenceEndDate: string;
  countMode: CountMode;
  listScope: ListScope;
  selectedBucket: ChartBucket | null;
  showDefectsOnly: boolean;
  timeFormat: TimeFormat;
  isLoading: boolean;
  timers?: OrderTimer[];
  timersNow?: number;
  stopwatches?: OrderStopwatch[];
  stopwatchesNow?: number;
  onScopeChange: (scope: ListScope) => void;
  onClearBucket: () => void;
  onSetShowDefectsOnly: (showDefects: boolean) => void;
  onPickFolder: () => void;
  onOpenPath?: (path: string) => void;
  onMutateEntry?: (mutation: OrderEntryMutation) => Promise<boolean>;
  onOpenOrderTimer?: (entry: OrderEntry) => void;
  onOpenOrderStopwatch?: (entry: OrderEntry) => void;
  onCopySuccess: (message: string) => void;
}

interface GroupedOrderRow {
  kind: 'group';
  key: string;
  orderNumber: string;
  badgeLabel: string;
  client: string;
  networkPath: string | null;
  time: string | null;
  entries: OrderEntry[];
}

interface SingleOrderRow {
  kind: 'single';
  key: string;
  badgeLabel: string;
  entry: OrderEntry;
}

type DisplayRow = SingleOrderRow | GroupedOrderRow;

interface DaySection {
  date: string;
  label: string;
  positionCount: number;
  uniqueOrderCount: number;
  rows: DisplayRow[];
}

const INITIAL_ROW_LIMIT = 150;
const LOAD_MORE_STEP = 150;

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const parts: { str: string; match: boolean }[] = [];

  let cursor = 0;
  let idx = lowerText.indexOf(lowerQuery, cursor);
  while (idx !== -1) {
    if (idx > cursor) {
      parts.push({ str: text.slice(cursor, idx), match: false });
    }
    parts.push({ str: text.slice(idx, idx + query.length), match: true });
    cursor = idx + query.length;
    idx = lowerText.indexOf(lowerQuery, cursor);
  }
  if (cursor < text.length) {
    parts.push({ str: text.slice(cursor), match: false });
  }

  if (parts.length === 0) return <>{text}</>;

  return (
    <>
      {parts.map((part, i) =>
        part.match ? (
          <mark
            key={i}
            className="bg-[rgba(6,182,212,0.22)] text-[#F4F4F5] rounded-[2px] px-[1px]"
          >
            {part.str}
          </mark>
        ) : (
          <Fragment key={i}>{part.str}</Fragment>
        )
      )}
    </>
  );
}

function buildGroupedBadge(orderNumber: string, entries: OrderEntry[]): string {
  const subs = entries
    .map((e) => e.subIndex)
    .filter((s): s is string => s !== null && /^\d+$/.test(s))
    .map(Number);

  if (subs.length === entries.length && subs.length > 1) {
    const min = Math.min(...subs);
    const max = Math.max(...subs);
    if (max - min + 1 === subs.length) {
      return `${orderNumber}_${min}..${max}`;
    }
  }
  return `${orderNumber} ×${entries.length}`;
}

export function OrdersListPanel({
  allDays,
  periodDays,
  referenceEndDate,
  countMode,
  listScope,
  selectedBucket,
  showDefectsOnly,
  timeFormat,
  isLoading,
  timers = [],
  timersNow = 0,
  stopwatches = [],
  stopwatchesNow = 0,
  onScopeChange,
  onClearBucket,
  onSetShowDefectsOnly,
  onPickFolder,
  onOpenPath,
  onMutateEntry,
  onOpenOrderTimer,
  onOpenOrderStopwatch,
  onCopySuccess,
}: OrdersListPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [rowLimit, setRowLimit] = useState(INITIAL_ROW_LIMIT);
  const [contextMenu, setContextMenu] = useState<EntryContextMenuState | null>(null);
  const [entryDialog, setEntryDialog] = useState<EntryDialogState | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const timersByOrderId = useMemo(() => {
    const map = new Map<string, OrderTimer>();
    for (const timer of timers) {
      if (timer.order?.orderId && !map.has(timer.order.orderId)) {
        map.set(timer.order.orderId, timer);
      }
    }
    return map;
  }, [timers]);

  const stopwatchesByOrderId = useMemo(() => {
    const map = new Map<string, OrderStopwatch>();
    for (const sw of stopwatches) {
      if (sw.order?.orderId && !map.has(sw.order.orderId)) {
        map.set(sw.order.orderId, sw);
      }
    }
    return map;
  }, [stopwatches]);

  const openEntryContextMenu = (e: React.MouseEvent, entry: OrderEntry) => {
    if (!onMutateEntry && !onOpenOrderTimer && !onOpenOrderStopwatch) return;
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ entry, x: e.clientX, y: e.clientY });
  };

  const handleSelectMenuAction = (mode: EntryDialogMode, entry: OrderEntry) => {
    if (mode === 'set-timer') {
      onOpenOrderTimer?.(entry);
      return;
    }
    if (mode === 'set-stopwatch') {
      onOpenOrderStopwatch?.(entry);
      return;
    }
    setEntryDialog({ mode, entry });
  };

  const handleConfirmEntryMutation = async (mutation: OrderEntryMutation) => {
    if (!onMutateEntry) return;
    setIsMutating(true);
    try {
      const ok = await onMutateEntry(mutation);
      if (ok) {
        setEntryDialog(null);
      }
    } finally {
      setIsMutating(false);
    }
  };

  // Global Ctrl+F / Cmd+F matched via e.code === 'KeyF' (works on uk-UA & en-US layouts)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyF') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Reset pagination when filters/scope change
  useEffect(() => {
    setRowLimit(INITIAL_ROW_LIMIT);
  }, [searchQuery, listScope, countMode, selectedBucket, periodDays, showDefectsOnly]);

  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  // Base days according to scope + optional pinned chart bucket
  const scopedDays = useMemo(() => {
    const base = listScope === 'period' ? periodDays : allDays;
    if (!selectedBucket) return base;

    return base.filter(
      (day) => day.date >= selectedBucket.startDate && day.date <= selectedBucket.endDate
    );
  }, [allDays, periodDays, listScope, selectedBucket]);

  const { ordersInScopeCount, defectsInScopeCount } = useMemo(() => {
    let ordersCount = 0;
    let defectsCount = 0;

    for (const day of scopedDays) {
      if (selectedBucket?.hour !== undefined) {
        const hourOrders = day.orders.filter(
          (o) => o.time && Number(o.time.split(':')[0]) === selectedBucket.hour
        );
        const hourDefects = day.defects.filter(
          (o) => o.time && Number(o.time.split(':')[0]) === selectedBucket.hour
        );
        ordersCount +=
          countMode === 'positions'
            ? hourOrders.length
            : new Set(hourOrders.map((o) => o.orderNumber)).size;
        defectsCount +=
          countMode === 'positions'
            ? hourDefects.length
            : new Set(hourDefects.map((o) => o.orderNumber)).size;
      } else {
        ordersCount +=
          countMode === 'positions' ? day.positionCount : day.uniqueOrderCount;
        defectsCount +=
          countMode === 'positions'
            ? day.defects.length
            : new Set(day.defects.map((o) => o.orderNumber)).size;
      }
    }

    return { ordersInScopeCount: ordersCount, defectsInScopeCount: defectsCount };
  }, [scopedDays, selectedBucket, countMode]);

  const totalInScopeCount = showDefectsOnly ? defectsInScopeCount : ordersInScopeCount;

  const { daySections, filteredCount, totalRenderedRows } = useMemo(() => {
    const sections: DaySection[] = [];
    let matchedCount = 0;
    let totalRows = 0;

    for (const day of scopedDays) {
      let dayOrders = showDefectsOnly ? day.defects : day.orders;

      // Narrow to hour if a day-view hour bucket is pinned
      if (selectedBucket?.hour !== undefined) {
        dayOrders = dayOrders.filter(
          (o) => o.time && Number(o.time.split(':')[0]) === selectedBucket.hour
        );
      }

      if (normalizedQuery) {
        const dateUk = formatDateUk(day.date).toLowerCase();
        const dateIso = day.date.toLowerCase();
        const dateMatches = dateUk.includes(normalizedQuery) || dateIso.includes(normalizedQuery);

        if (!dateMatches) {
          dayOrders = dayOrders.filter((entry) => {
            const code = formatOrderCode(entry).toLowerCase();
            return (
              code.includes(normalizedQuery) ||
              entry.orderNumber.toLowerCase().includes(normalizedQuery) ||
              entry.rawTitle.toLowerCase().includes(normalizedQuery) ||
              entry.client.toLowerCase().includes(normalizedQuery) ||
              (entry.networkPath ? entry.networkPath.toLowerCase().includes(normalizedQuery) : false) ||
              (entry.note ? entry.note.toLowerCase().includes(normalizedQuery) : false) ||
              (entry.extraPath ? entry.extraPath.toLowerCase().includes(normalizedQuery) : false)
            );
          });
        }
      }

      if (dayOrders.length === 0) continue;

      const dayUniqueOrders = new Set(dayOrders.map((o) => o.orderNumber)).size;
      const rows: DisplayRow[] = [];

      if (countMode === 'positions') {
        for (const entry of dayOrders) {
          rows.push({
            kind: 'single',
            key: entry.id,
            badgeLabel: formatOrderCode(entry),
            entry,
          });
        }
        matchedCount += dayOrders.length;
      } else {
        // Group entries sharing same orderNumber on the same day
        const byOrderNum = new Map<string, OrderEntry[]>();
        for (const entry of dayOrders) {
          const existing = byOrderNum.get(entry.orderNumber);
          if (existing) {
            existing.push(entry);
          } else {
            byOrderNum.set(entry.orderNumber, [entry]);
          }
        }

        for (const [orderNumber, groupEntries] of byOrderNum.entries()) {
          if (groupEntries.length === 1) {
            const entry = groupEntries[0];
            rows.push({
              kind: 'single',
              key: entry.id,
              badgeLabel: formatOrderCode(entry),
              entry,
            });
          } else {
            const first = groupEntries[0];
            rows.push({
              kind: 'group',
              key: `${day.date}-group-${orderNumber}`,
              orderNumber,
              badgeLabel: buildGroupedBadge(orderNumber, groupEntries),
              client: first.client,
              networkPath: first.networkPath,
              time: first.time,
              entries: groupEntries,
            });
          }
        }
        matchedCount += byOrderNum.size;
      }

      totalRows += rows.length;
      sections.push({
        date: day.date,
        label: formatRelativeDayLabel(day.date, referenceEndDate),
        positionCount: dayOrders.length,
        uniqueOrderCount: dayUniqueOrders,
        rows,
      });
    }

    return {
      daySections: sections,
      filteredCount: matchedCount,
      totalRenderedRows: totalRows,
    };
  }, [scopedDays, selectedBucket, normalizedQuery, countMode, referenceEndDate, showDefectsOnly]);

  // Apply incremental pagination cap across sections to preserve 60fps on 1,000+ entries
  const { visibleSections, hasMoreRows, remainingRows } = useMemo(() => {
    if (totalRenderedRows <= rowLimit) {
      return { visibleSections: daySections, hasMoreRows: false, remainingRows: 0 };
    }

    const sliced: DaySection[] = [];
    let count = 0;
    for (const sec of daySections) {
      if (count >= rowLimit) break;
      const available = rowLimit - count;
      if (sec.rows.length <= available) {
        sliced.push(sec);
        count += sec.rows.length;
      } else {
        sliced.push({
          ...sec,
          rows: sec.rows.slice(0, available),
        });
        count += available;
      }
    }

    return {
      visibleSections: sliced,
      hasMoreRows: true,
      remainingRows: totalRenderedRows - count,
    };
  }, [daySections, totalRenderedRows, rowLimit]);

  const handleCopyPath = async (id: string, path: string) => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(path);
      copied = true;
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = path;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        textarea.remove();
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedId(id);
      onCopySuccess('Шлях скопійовано в буфер');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } else {
      onCopySuccess('Не вдалося скопіювати шлях');
    }
  };

  const toggleGroupExpand = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const pinnedChipLabel = useMemo(() => {
    if (!selectedBucket) return null;
    if (selectedBucket.hour !== undefined) {
      return `${formatDateUk(selectedBucket.startDate)} · ${formatHourAxisLabel(
        selectedBucket.hour,
        timeFormat
      )}`;
    }
    if (selectedBucket.startDate === selectedBucket.endDate) {
      return formatDateUk(selectedBucket.startDate);
    }
    return `${formatShortDateUk(selectedBucket.startDate)}–${formatShortDateUk(
      selectedBucket.endDate
    )}`;
  }, [selectedBucket, timeFormat]);

  const countBadgeText =
    trimmedQuery && filteredCount !== totalInScopeCount
      ? `${filteredCount} / ${totalInScopeCount}`
      : `${filteredCount}`;
  void countBadgeText;

  return (
    <section
      aria-label="Закриті замовлення"
      className="bg-[#0E1014] border border-[#1E212B] rounded-[9px] p-5 flex flex-col min-h-[340px] lg:min-h-0"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2.5 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div
            role="tablist"
            aria-label="Тип записів"
            className="inline-flex items-center bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!showDefectsOnly}
              onClick={() => onSetShowDefectsOnly(false)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[12.5px] font-medium rounded-[6px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
                !showDefectsOnly
                  ? 'bg-[rgba(6,182,212,0.14)] text-[#F4F4F5] border border-[rgba(6,182,212,0.35)]'
                  : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              <span>Замовлення</span>
              <span className="font-mono-tabular text-[11px] opacity-80">
                {!showDefectsOnly && trimmedQuery && filteredCount !== totalInScopeCount
                  ? `${filteredCount}/${ordersInScopeCount}`
                  : ordersInScopeCount}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showDefectsOnly}
              onClick={() => onSetShowDefectsOnly(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[12.5px] font-medium rounded-[6px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F59E0B] ${
                showDefectsOnly
                  ? 'bg-[rgba(245,158,11,0.14)] text-[#FBBF24] border border-[rgba(245,158,11,0.4)]'
                  : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" />
              <span>Брак</span>
              <span className="font-mono-tabular text-[11px] opacity-80">
                {showDefectsOnly && trimmedQuery && filteredCount !== totalInScopeCount
                  ? `${filteredCount}/${defectsInScopeCount}`
                  : defectsInScopeCount}
              </span>
            </button>
          </div>

          {pinnedChipLabel && (
            <button
              type="button"
              onClick={onClearBucket}
              title="Скинути фільтр точки графіка"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[11.5px] font-mono-tabular text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150"
            >
              <span>{pinnedChipLabel}</span>
              <X className="w-3 h-3 text-[#06B6D4]" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Обсяг списку"
          className="inline-flex items-center bg-[#090A0D] border border-[#1E212B] rounded-[8px] p-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => onScopeChange('period')}
            aria-pressed={listScope === 'period'}
            className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
              listScope === 'period'
                ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            Період
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('all')}
            aria-pressed={listScope === 'all'}
            className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4] ${
              listScope === 'all'
                ? 'bg-[#151820] text-[#F4F4F5] border border-[#262B38]'
                : 'text-[#8E95A5] hover:text-[#F4F4F5] border border-transparent'
            }`}
          >
            Вся база
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative mt-3 shrink-0">
        <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.code === 'Escape') {
              e.preventDefault();
              setSearchQuery('');
              searchInputRef.current?.blur();
            }
          }}
          placeholder={
            showDefectsOnly
              ? 'Пошук по браку за номером, клієнтом або шляхом... (Ctrl+F)'
              : 'Пошук за номером, клієнтом або шляхом... (Ctrl+F)'
          }
          aria-label={showDefectsOnly ? 'Пошук браку' : 'Пошук замовлень'}
          className="w-full bg-[#050505] border border-[#1E212B] focus:border-[#06B6D4] rounded-[7px] pl-8 pr-8 py-1.5 text-[12.5px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none transition-colors duration-150"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              searchInputRef.current?.focus();
            }}
            aria-label="Очистити пошук"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#6B7280] hover:text-[#F4F4F5] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Scrollable Date-Grouped List */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar mt-3 pr-1">
        {isLoading ? (
          <div className="space-y-3 py-1">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-9 rounded-md bg-[#151820]/60 animate-pulse"
              />
            ))}
          </div>
        ) : visibleSections.length === 0 ? (
          <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4">
            {allDays.length === 0 ? (
              <>
                <p className="text-[13px] font-medium text-[#D4D4D8] max-w-[320px] leading-snug">
                  Оберіть папку Obsidian «Замовлення» для завантаження статистики
                </p>
                <p className="mt-1 text-[12px] text-[#6B7280] max-w-[320px]">
                  Файли щоденних нотаток формату YYYY-MM-DD.md читаються лише для перегляду.
                </p>
                <button
                  type="button"
                  onClick={onPickFolder}
                  className="mt-3.5 inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-[12.5px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                >
                  <Folder className="w-3.5 h-3.5 text-[#06B6D4]" />
                  <span>Обрати папку Замовлення</span>
                </button>
              </>
            ) : trimmedQuery ? (
              <>
                <p className="text-[13px] font-medium text-[#8E95A5]">
                  Нічого не знайдено за запитом «{trimmedQuery}»
                </p>
                {listScope === 'period' && (
                  <button
                    type="button"
                    onClick={() => onScopeChange('all')}
                    className="mt-2.5 px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(6,182,212,0.14)] border border-[rgba(6,182,212,0.35)] text-[#F4F4F5] hover:bg-[rgba(6,182,212,0.22)] transition-colors"
                  >
                    Шукати по всій базі
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="text-[13px] font-medium text-[#8E95A5]">
                  {showDefectsOnly
                    ? 'За вибраний період записів браку немає'
                    : 'За вибраний період закритих замовлень немає'}
                </p>
                <div className="mt-2.5 flex items-center gap-2 flex-wrap justify-center">
                  {showDefectsOnly && (
                    <button
                      type="button"
                      onClick={() => onSetShowDefectsOnly(false)}
                      className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[rgba(217,119,6,0.14)] border border-[rgba(217,119,6,0.4)] text-[#FBBF24] hover:bg-[rgba(217,119,6,0.22)] transition-colors"
                    >
                      Показати закриті замовлення
                    </button>
                  )}
                  {selectedBucket && (
                    <button
                      type="button"
                      onClick={onClearBucket}
                      className="px-3 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#151820] border border-[#1E212B] text-[#D4D4D8] hover:text-[#F4F4F5] transition-colors"
                    >
                      Показати весь період
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleSections.map((section) => (
              <div key={section.date}>
                {/* Day Header */}
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#181B23]">
                  <span className="text-[12px] font-medium text-[#D4D4D8] tabular-nums">
                    {section.label}
                  </span>
                  <span className="text-[11.5px] text-[#6B7280] tabular-nums whitespace-nowrap">
                    {formatPluralUk(
                      section.positionCount,
                      'позиція',
                      'позиції',
                      'позицій'
                    )}{' '}
                    ·{' '}
                    {formatPluralUk(
                      section.uniqueOrderCount,
                      'замовлення',
                      'замовлення',
                      'замовлень'
                    )}
                  </span>
                </div>

                {/* Day Rows */}
                <div className="divide-y divide-[#181B23]">
                  {section.rows.map((row) => {
                    if (row.kind === 'single') {
                      const { entry, badgeLabel } = row;
                      const isCopied = copiedId === entry.id;
                      const hasNoteBlock = Boolean(entry.note || entry.extraPath);
                      const entryTimer = timersByOrderId.get(entry.id);
                      const entryTimerRemaining = entryTimer
                        ? getTimerRemainingMs(entryTimer, timersNow)
                        : 0;
                      const isEntryTimerDone =
                        entryTimer &&
                        (entryTimer.status === 'completed' || entryTimerRemaining <= 0);
                      const entryStopwatch = stopwatchesByOrderId.get(entry.id);
                      const entryStopwatchElapsed = entryStopwatch
                        ? getStopwatchElapsedMs(entryStopwatch, stopwatchesNow)
                        : 0;
                      return (
                        <div
                          key={row.key}
                          onContextMenu={(e) => openEntryContextMenu(e, entry)}
                          className="py-2 px-1.5 -mx-1.5 rounded-[6px] hover:bg-[#151820]/60 transition-colors duration-150"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`font-mono-tabular text-[11.5px] font-medium px-2 py-0.5 rounded-[5px] border shrink-0 ${
                                showDefectsOnly
                                  ? 'bg-[rgba(217,119,6,0.12)] border-[rgba(217,119,6,0.35)] text-[#FBBF24]'
                                  : 'bg-[rgba(6,182,212,0.08)] border-[rgba(6,182,212,0.22)] text-[#E4E4E7]'
                              }`}
                            >
                              <HighlightText text={badgeLabel} query={trimmedQuery} />
                            </span>

                            <span
                              className="text-[13px] font-medium text-[#F4F4F5] truncate min-w-[80px] max-w-[140px] shrink-0"
                              title={entry.client || entry.rawTitle}
                            >
                              {entry.client ? (
                                <HighlightText text={entry.client} query={trimmedQuery} />
                              ) : (
                                <span className="text-[#6B7280]">—</span>
                              )}
                            </span>

                            <span
                              className="flex-1 min-w-0 font-mono text-[11.5px] text-[#6B7280] truncate"
                              title={entry.networkPath ?? undefined}
                            >
                              {entry.networkPath ? (
                                <HighlightText
                                  text={entry.networkPath}
                                  query={trimmedQuery}
                                />
                              ) : (
                                ''
                              )}
                            </span>

                            {entryStopwatch && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOrderStopwatch?.(entry);
                                }}
                                title={entryStopwatch.label || 'Відкрити секундомір'}
                                className={`inline-flex items-center gap-1 h-[23px] font-mono-tabular text-[11px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                  entryStopwatch.status === 'running'
                                    ? 'bg-[#10B981]/12 border-[#10B981]/40 text-[#10B981]'
                                    : entryStopwatch.status === 'completed'
                                      ? 'bg-[#151820] border-[#262B38] text-[#D4D4D8]'
                                      : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>{formatStopwatchDuration(entryStopwatchElapsed)}</span>
                              </button>
                            )}

                            {entryTimer && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOrderTimer?.(entry);
                                }}
                                title={entryTimer.label || 'Відкрити таймер'}
                                className={`inline-flex items-center gap-1 h-[23px] font-mono-tabular text-[11px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                  isEntryTimerDone
                                    ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]'
                                    : entryTimer.status === 'running'
                                      ? 'bg-[#06B6D4]/12 border-[#06B6D4]/35 text-[#06B6D4]'
                                      : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                                }`}
                              >
                                <Timer className="w-3 h-3 shrink-0" />
                                <span>
                                  {isEntryTimerDone
                                    ? 'Готово'
                                    : formatTimerDuration(entryTimerRemaining)}
                                </span>
                              </button>
                            )}

                            {hasNoteBlock && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEntryDialog({ mode: 'set-note', entry });
                                }}
                                title={entry.note || entry.extraPath || 'Нотатка'}
                                aria-label="Відкрити нотатку"
                                className="inline-flex items-center justify-center gap-1 h-[23px] px-1.5 rounded-[4px] border border-[#A78BFA]/35 bg-[#A78BFA]/12 text-[#C4B5FD] hover:bg-[#A78BFA]/22 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]"
                              >
                                <StickyNote className="w-3.5 h-3.5 text-[#A78BFA]" />
                              </button>
                            )}

                            {entry.amount !== null && (
                              <span
                                className={`inline-flex items-center h-[23px] font-mono-tabular text-[11.5px] font-medium px-1.5 rounded-[4px] border shrink-0 ${
                                  entry.isDefect
                                    ? 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30'
                                    : 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30'
                                }`}
                              >
                                {formatCurrencyUah(entry.amount)}
                              </span>
                            )}

                            {entry.time && (
                              <span className="font-mono-tabular text-[11.5px] text-[#8E95A5] shrink-0">
                                {formatTimeDisplay(entry.time, timeFormat)}
                              </span>
                            )}

                            {(entry.networkPath || entry.extraPath) && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                {entry.extraPath && onOpenPath && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenPath(entry.extraPath!);
                                    }}
                                    title={`Відкрити шлях перевірки: ${entry.extraPath}`}
                                    aria-label="Відкрити шлях перевірки в Провіднику"
                                    className="p-1 rounded text-[#A78BFA] hover:text-[#C4B5FD] hover:bg-[#A78BFA]/15 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]"
                                  >
                                    <FolderOpen className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {entry.networkPath && onOpenPath && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPath(entry.networkPath!)}
                                    title="Відкрити папку в Провіднику"
                                    aria-label="Відкрити папку в Провіднику"
                                    className="p-1 rounded text-[#6B7280] hover:text-[#06B6D4] hover:bg-[#151820] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                                  >
                                    <FolderOpen className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {entry.networkPath && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyPath(entry.id, entry.networkPath!)
                                    }
                                    title="Копіювати мережевий шлях"
                                    aria-label="Копіювати мережевий шлях"
                                    className="p-1 rounded text-[#6B7280] hover:text-[#06B6D4] hover:bg-[#151820] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3.5 h-3.5 text-[#06B6D4]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    // Expandable grouped row in 'unique' mode
                    const isExpanded = expandedGroups.has(row.key);
                    const isGroupCopied = copiedId === row.key;
                    const groupAmount = row.entries.reduce(
                      (sum, item) => sum + (item.amount ?? 0),
                      0
                    );
                    const hasGroupAmount = row.entries.some((item) => item.amount !== null);
                    const groupNoteEntries = row.entries.filter((item) =>
                      Boolean(item.note || item.extraPath)
                    );
                    const hasGroupNotes = groupNoteEntries.length > 0;
                    const groupExtraPath =
                      row.entries.find((item) => Boolean(item.extraPath))?.extraPath ??
                      null;
                    const groupTimerEntry = row.entries.find((item) =>
                      timersByOrderId.has(item.id)
                    );
                    const groupTimer = groupTimerEntry
                      ? timersByOrderId.get(groupTimerEntry.id)
                      : undefined;
                    const groupTimerRemaining = groupTimer
                      ? getTimerRemainingMs(groupTimer, timersNow)
                      : 0;
                    const isGroupTimerDone =
                      groupTimer &&
                      (groupTimer.status === 'completed' || groupTimerRemaining <= 0);
                    const groupStopwatchEntry = row.entries.find((item) =>
                      stopwatchesByOrderId.has(item.id)
                    );
                    const groupStopwatch = groupStopwatchEntry
                      ? stopwatchesByOrderId.get(groupStopwatchEntry.id)
                      : undefined;
                    const groupStopwatchElapsed = groupStopwatch
                      ? getStopwatchElapsedMs(groupStopwatch, stopwatchesNow)
                      : 0;
                    return (
                      <div key={row.key}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleGroupExpand(row.key)}
                          onContextMenu={(e) => openEntryContextMenu(e, row.entries[0])}
                          onKeyDown={(e) => {
                            if (e.code === 'Enter' || e.code === 'Space') {
                              e.preventDefault();
                              toggleGroupExpand(row.key);
                            }
                          }}
                          className="flex items-center gap-2.5 py-2 px-1.5 -mx-1.5 rounded-[6px] hover:bg-[#151820]/60 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#06B6D4]"
                        >
                          <span className="text-[#6B7280] shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>

                          <span
                            className={`font-mono-tabular text-[11.5px] font-medium px-2 py-0.5 rounded-[5px] border shrink-0 ${
                              showDefectsOnly
                                ? 'bg-[rgba(217,119,6,0.14)] border-[rgba(217,119,6,0.4)] text-[#FBBF24]'
                                : 'bg-[rgba(6,182,212,0.12)] border-[rgba(6,182,212,0.3)] text-[#F4F4F5]'
                            }`}
                          >
                            <HighlightText
                              text={row.badgeLabel}
                              query={trimmedQuery}
                            />
                          </span>

                          <span
                            className="text-[13px] font-medium text-[#F4F4F5] truncate min-w-[75px] max-w-[135px] shrink-0"
                            title={row.client}
                          >
                            {row.client ? (
                              <HighlightText text={row.client} query={trimmedQuery} />
                            ) : (
                              <span className="text-[#6B7280]">—</span>
                            )}
                          </span>

                          <span
                            className="flex-1 min-w-0 font-mono text-[11.5px] text-[#6B7280] truncate"
                            title={row.networkPath ?? undefined}
                          >
                            {row.networkPath ?? ''}
                          </span>

                          {groupStopwatch && groupStopwatchEntry && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenOrderStopwatch?.(groupStopwatchEntry);
                              }}
                              title={groupStopwatch.label || 'Відкрити секундомір'}
                              className={`inline-flex items-center gap-1 h-[23px] font-mono-tabular text-[11px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                groupStopwatch.status === 'running'
                                  ? 'bg-[#10B981]/12 border-[#10B981]/40 text-[#10B981]'
                                  : groupStopwatch.status === 'completed'
                                    ? 'bg-[#151820] border-[#262B38] text-[#D4D4D8]'
                                    : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{formatStopwatchDuration(groupStopwatchElapsed)}</span>
                            </button>
                          )}

                          {groupTimer && groupTimerEntry && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenOrderTimer?.(groupTimerEntry);
                              }}
                              title={groupTimer.label || 'Відкрити таймер'}
                              className={`inline-flex items-center gap-1 h-[23px] font-mono-tabular text-[11px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                isGroupTimerDone
                                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]'
                                  : groupTimer.status === 'running'
                                    ? 'bg-[#06B6D4]/12 border-[#06B6D4]/35 text-[#06B6D4]'
                                    : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                              }`}
                            >
                              <Timer className="w-3 h-3 shrink-0" />
                              <span>
                                {isGroupTimerDone
                                  ? 'Готово'
                                  : formatTimerDuration(groupTimerRemaining)}
                              </span>
                            </button>
                          )}

                          {hasGroupNotes && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (groupNoteEntries.length === 1) {
                                  setEntryDialog({
                                    mode: 'set-note',
                                    entry: groupNoteEntries[0],
                                  });
                                } else {
                                  toggleGroupExpand(row.key);
                                }
                              }}
                              title={
                                groupNoteEntries.length === 1
                                  ? groupNoteEntries[0].note ||
                                    groupNoteEntries[0].extraPath ||
                                    'Нотатка'
                                  : `Нотатки у ${groupNoteEntries.length} позиціях`
                              }
                              aria-label="Нотатка у групі"
                              className="inline-flex items-center justify-center gap-1 h-[23px] px-1.5 rounded-[4px] border border-[#A78BFA]/35 bg-[#A78BFA]/12 text-[#C4B5FD] hover:bg-[#A78BFA]/22 transition-colors shrink-0"
                            >
                              <StickyNote className="w-3.5 h-3.5 text-[#A78BFA]" />
                              {groupNoteEntries.length > 1 && (
                                <span className="font-mono-tabular text-[11px]">
                                  {groupNoteEntries.length}
                                </span>
                              )}
                            </button>
                          )}

                          {hasGroupAmount && (
                            <span
                              className={`inline-flex items-center h-[23px] font-mono-tabular text-[11.5px] font-medium px-1.5 rounded-[4px] border shrink-0 ${
                                showDefectsOnly
                                  ? 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30'
                                  : 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30'
                              }`}
                            >
                              {formatCurrencyUah(groupAmount)}
                            </span>
                          )}

                          {row.time && (
                            <span className="font-mono-tabular text-[11.5px] text-[#8E95A5] shrink-0">
                              {formatTimeDisplay(row.time, timeFormat)}
                            </span>
                          )}

                          {(row.networkPath || groupExtraPath) && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              {groupExtraPath && onOpenPath && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenPath(groupExtraPath);
                                  }}
                                  title={`Відкрити шлях перевірки: ${groupExtraPath}`}
                                  aria-label="Відкрити шлях перевірки в Провіднику"
                                  className="p-1 rounded text-[#A78BFA] hover:text-[#C4B5FD] hover:bg-[#A78BFA]/15 transition-colors shrink-0"
                                >
                                  <FolderOpen className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {row.networkPath && onOpenPath && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenPath(row.networkPath!);
                                  }}
                                  title="Відкрити папку в Провіднику"
                                  aria-label="Відкрити папку в Провіднику"
                                  className="p-1 rounded text-[#6B7280] hover:text-[#06B6D4] hover:bg-[#151820] transition-colors shrink-0"
                                >
                                  <FolderOpen className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {row.networkPath && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCopyPath(row.key, row.networkPath!);
                                  }}
                                  title="Копіювати мережевий шлях"
                                  aria-label="Копіювати мережевий шлях"
                                  className="p-1 rounded text-[#6B7280] hover:text-[#06B6D4] hover:bg-[#151820] transition-colors shrink-0"
                                >
                                  {isGroupCopied ? (
                                    <Check className="w-3.5 h-3.5 text-[#06B6D4]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="pl-6 pb-1.5 space-y-1">
                            {row.entries.map((sub) => {
                              const isSubCopied = copiedId === sub.id;
                              const hasSubNoteBlock = Boolean(sub.note || sub.extraPath);
                              const subTimer = timersByOrderId.get(sub.id);
                              const subTimerRemaining = subTimer
                                ? getTimerRemainingMs(subTimer, timersNow)
                                : 0;
                              const isSubTimerDone =
                                subTimer &&
                                (subTimer.status === 'completed' || subTimerRemaining <= 0);
                              const subStopwatch = stopwatchesByOrderId.get(sub.id);
                              const subStopwatchElapsed = subStopwatch
                                ? getStopwatchElapsedMs(subStopwatch, stopwatchesNow)
                                : 0;
                              return (
                                <div
                                  key={sub.id}
                                  onContextMenu={(e) => openEntryContextMenu(e, sub)}
                                  className="py-1 px-2 rounded-[5px] bg-[#090A0D] border border-[#181B23]"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span className="font-mono-tabular text-[11px] text-[#8E95A5] shrink-0">
                                      <HighlightText
                                        text={formatOrderCode(sub)}
                                        query={trimmedQuery}
                                      />
                                    </span>
                                    <span className="text-[12px] text-[#D4D4D8] truncate max-w-[120px] shrink-0">
                                      {sub.client ? (
                                        <HighlightText
                                          text={sub.client}
                                          query={trimmedQuery}
                                        />
                                      ) : (
                                        '—'
                                      )}
                                    </span>
                                    <span
                                      className="flex-1 min-w-0 font-mono text-[11px] text-[#6B7280] truncate"
                                      title={sub.networkPath ?? undefined}
                                    >
                                      {sub.networkPath ? (
                                        <HighlightText
                                          text={sub.networkPath}
                                          query={trimmedQuery}
                                        />
                                      ) : (
                                        ''
                                      )}
                                    </span>
                                    {subStopwatch && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onOpenOrderStopwatch?.(sub);
                                        }}
                                        title={subStopwatch.label || 'Відкрити секундомір'}
                                        className={`inline-flex items-center gap-1 h-[21px] font-mono-tabular text-[10.5px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                          subStopwatch.status === 'running'
                                            ? 'bg-[#10B981]/12 border-[#10B981]/40 text-[#10B981]'
                                            : subStopwatch.status === 'completed'
                                              ? 'bg-[#151820] border-[#262B38] text-[#D4D4D8]'
                                              : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                                        }`}
                                      >
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span>{formatStopwatchDuration(subStopwatchElapsed)}</span>
                                      </button>
                                    )}
                                    {subTimer && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onOpenOrderTimer?.(sub);
                                        }}
                                        title={subTimer.label || 'Відкрити таймер'}
                                        className={`inline-flex items-center gap-1 h-[21px] font-mono-tabular text-[10.5px] font-medium px-1.5 rounded-[4px] border transition-colors shrink-0 ${
                                          isSubTimerDone
                                            ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]'
                                            : subTimer.status === 'running'
                                              ? 'bg-[#06B6D4]/12 border-[#06B6D4]/35 text-[#06B6D4]'
                                              : 'bg-[#151820] border-[#262B38] text-[#8E95A5]'
                                        }`}
                                      >
                                        <Timer className="w-3 h-3 shrink-0" />
                                        <span>
                                          {isSubTimerDone
                                            ? 'Готово'
                                            : formatTimerDuration(subTimerRemaining)}
                                        </span>
                                      </button>
                                    )}
                                    {hasSubNoteBlock && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEntryDialog({ mode: 'set-note', entry: sub });
                                        }}
                                        title={sub.note || sub.extraPath || 'Нотатка'}
                                        aria-label="Відкрити нотатку"
                                        className="inline-flex items-center justify-center gap-1 h-[21px] px-1.5 rounded-[4px] border border-[#A78BFA]/35 bg-[#A78BFA]/12 text-[#C4B5FD] hover:bg-[#A78BFA]/22 transition-colors shrink-0"
                                      >
                                        <StickyNote className="w-3 h-3 text-[#A78BFA]" />
                                      </button>
                                    )}
                                    {sub.amount !== null && (
                                      <span
                                        className={`inline-flex items-center h-[21px] font-mono-tabular text-[11px] font-medium px-1.5 rounded-[4px] border shrink-0 ${
                                          sub.isDefect
                                            ? 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30'
                                            : 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30'
                                        }`}
                                      >
                                        {formatCurrencyUah(sub.amount)}
                                      </span>
                                    )}
                                    {sub.time && (
                                      <span className="font-mono-tabular text-[11px] text-[#8E95A5] shrink-0">
                                        {formatTimeDisplay(sub.time, timeFormat)}
                                      </span>
                                    )}
                                    {(sub.networkPath || sub.extraPath) && (
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        {sub.extraPath && onOpenPath && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onOpenPath(sub.extraPath!);
                                            }}
                                            title={`Відкрити шлях перевірки: ${sub.extraPath}`}
                                            aria-label="Відкрити шлях перевірки в Провіднику"
                                            className="p-0.5 rounded text-[#A78BFA] hover:text-[#C4B5FD] hover:bg-[#A78BFA]/15 transition-colors shrink-0"
                                          >
                                            <FolderOpen className="w-3 h-3" />
                                          </button>
                                        )}
                                        {sub.networkPath && onOpenPath && (
                                          <button
                                            type="button"
                                            onClick={() => onOpenPath(sub.networkPath!)}
                                            title="Відкрити папку в Провіднику"
                                            aria-label="Відкрити папку в Провіднику"
                                            className="p-0.5 rounded text-[#6B7280] hover:text-[#06B6D4] transition-colors shrink-0"
                                          >
                                            <FolderOpen className="w-3 h-3" />
                                          </button>
                                        )}
                                        {sub.networkPath && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCopyPath(sub.id, sub.networkPath!)
                                            }
                                            title="Копіювати мережевий шлях"
                                            aria-label="Копіювати мережевий шлях"
                                            className="p-0.5 rounded text-[#6B7280] hover:text-[#06B6D4] transition-colors shrink-0"
                                          >
                                            {isSubCopied ? (
                                              <Check className="w-3 h-3 text-[#06B6D4]" />
                                            ) : (
                                              <Copy className="w-3 h-3" />
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {hasMoreRows && (
              <div className="pt-1 pb-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setRowLimit((prev) => prev + LOAD_MORE_STEP)}
                  className="px-3.5 py-1.5 rounded-[7px] text-[12px] font-medium bg-[#151820] border border-[#1E212B] text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#2C3140] transition-colors"
                >
                  Показати ще (залишилось {remainingRows})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <EntryContextMenu
        menu={contextMenu}
        onAction={handleSelectMenuAction}
        onClose={() => setContextMenu(null)}
      />

      <EntryActionModal
        dialog={entryDialog}
        isSubmitting={isMutating}
        onOpenPath={onOpenPath}
        onCopyExtraPath={(extraPath) => handleCopyPath('modal-extra', extraPath)}
        onSubmit={handleConfirmEntryMutation}
        onClose={() => setEntryDialog(null)}
      />
    </section>
  );
}

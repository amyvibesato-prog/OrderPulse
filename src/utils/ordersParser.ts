import type {
  DayRecord,
  OrderEntry,
  ParserSectionRules,
  ParseWarning,
  ParseWarningKind,
} from '../types/orders';

const DEFAULT_SECTION_RULES: ParserSectionRules = {
  ordersHeaders: ['Замовлення', 'Закриті замовлення'],
  defectsHeaders: ['Брак'],
  ignoredHeaders: ['Обід'],
};

const ORDER_FILE_REGEX = /^\d{4}-\d{2}-\d{2}\.md$/;

const KNOWN_NON_ORDER_SECTIONS = new Set([
  'нотатки',
  'завдання',
  'плани',
  'коментарі',
  'примітки',
  'підсумки',
  'обід',
  'перерва',
  'загальне',
  'інше',
  'todo',
  'notes',
]);

export function isValidOrderFileName(fileName: string): boolean {
  return ORDER_FILE_REGEX.test(fileName.trim());
}

function stripMarkdownFormatting(text: string): string {
  return text.replace(/\*\*/g, '').replace(/__/g, '').trim();
}

function normalizeSectionRule(text: string): string {
  return stripMarkdownFormatting(text.replace(/^#+\s*/, '')).toLowerCase();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesIgnoredHeader(normalizedTitle: string, ignoredNormalized: string[]): boolean {
  for (const rule of ignoredNormalized) {
    if (!rule) continue;
    if (normalizedTitle === rule) return true;
    const prefixRe = new RegExp(`^${escapeRegExp(rule)}(?:$|\\s|[:(\\-—–])`);
    if (prefixRe.test(normalizedTitle)) return true;
  }
  return false;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function isLikelySectionTypo(normalized: string): boolean {
  if (!normalized) return false;
  if (
    normalized.startsWith('замов') ||
    normalized.startsWith('закрит') ||
    normalized.includes('брак')
  ) {
    return true;
  }
  return (
    levenshtein(normalized, 'замовлення') <= 3 ||
    levenshtein(normalized, 'закриті замовлення') <= 4 ||
    levenshtein(normalized, 'брак') <= 1
  );
}

interface ParsedEntryHeader {
  orderNumber: string;
  subIndex: string | null;
  client: string;
  time: string | null;
  rawTitle: string;
  hasValidOrderNumber: boolean;
}

export function parseOrderEntryHeader(rawHeader: string): ParsedEntryHeader {
  const cleaned = stripMarkdownFormatting(rawHeader);
  let work = cleaned;
  let time: string | null = null;

  const timeMatch = work.match(/\s*\((\d{1,2}:\d{2})\)\s*$/);
  if (timeMatch) {
    const [h, m] = timeMatch[1].split(':');
    time = `${h.padStart(2, '0')}:${m}`;
    work = work.slice(0, timeMatch.index).trim();
  }

  // Format 1: 8371_1_Ольховська
  const fullUnderscoreMatch = work.match(/^(\d+)_(\d+)_(.+)$/);
  if (fullUnderscoreMatch) {
    return {
      orderNumber: fullUnderscoreMatch[1],
      subIndex: fullUnderscoreMatch[2],
      client: fullUnderscoreMatch[3].trim(),
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Format 1b: СТП_1_8244_Бір енд блюз Сет / СТР_1_7744_Кирилюк (prefix_subIndex_orderNumber_client)
  const prefixedFullMatch = work.match(/^([A-Za-zА-Яа-яІіЇїЄєҐґ]+)_(\d+)_(\d+)_(.+)$/);
  if (prefixedFullMatch) {
    return {
      orderNumber: `${prefixedFullMatch[1]}_${prefixedFullMatch[3]}`,
      subIndex: prefixedFullMatch[2],
      client: prefixedFullMatch[4].trim(),
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Format 1c: СТП_8244_Клієнт (prefix_orderNumber_client)
  const prefixedShortMatch = work.match(/^([A-Za-zА-Яа-яІіЇїЄєҐґ]+)_(\d+)_(.+)$/);
  if (prefixedShortMatch) {
    return {
      orderNumber: `${prefixedShortMatch[1]}_${prefixedShortMatch[2]}`,
      subIndex: null,
      client: prefixedShortMatch[3].trim(),
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Format 2a: 8341_1 (order + subIndex without client)
  const subOnlyMatch = work.match(/^(\d+)_(\d+)$/);
  if (subOnlyMatch) {
    return {
      orderNumber: subOnlyMatch[1],
      subIndex: subOnlyMatch[2],
      client: '',
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Format 2b: 7218_Разовий (legacy underscore format)
  const legacyUnderscoreMatch = work.match(/^(\d+)_(.+)$/);
  if (legacyUnderscoreMatch) {
    return {
      orderNumber: legacyUnderscoreMatch[1],
      subIndex: null,
      client: legacyUnderscoreMatch[2].trim(),
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Format 3: 7181 Татчик (legacy space format)
  const legacySpaceMatch = work.match(/^(\d+)\s+(.+)$/);
  if (legacySpaceMatch) {
    return {
      orderNumber: legacySpaceMatch[1],
      subIndex: null,
      client: legacySpaceMatch[2].trim(),
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  // Fallback: pure number or unstructured text
  const numberOnlyMatch = work.match(/^(\d+)$/);
  if (numberOnlyMatch) {
    return {
      orderNumber: numberOnlyMatch[1],
      subIndex: null,
      client: '',
      time,
      rawTitle: cleaned,
      hasValidOrderNumber: true,
    };
  }

  return {
    orderNumber: work,
    subIndex: null,
    client: '',
    time,
    rawTitle: cleaned,
    hasValidOrderNumber: /^\d+/.test(work),
  };
}

function cleanNetworkPathLine(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('`') && trimmed.endsWith('`') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseAmountLine(line: string): number | null {
  const trimmed = stripMarkdownFormatting(line);
  const match = trimmed.match(/^сума\s*[:\-–—]\s*([\d\s.,]+)\s*(?:₴|грн\.?)?$/i);
  if (!match) return null;
  const normalized = match[1].replace(/\s+/g, '').replace(',', '.');
  const val = Number(normalized);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100) / 100;
}

export function parseNoteLine(line: string): string | null {
  const trimmed = stripMarkdownFormatting(line);
  const match = trimmed.match(/^нотатка\s*:\s*(.+)$/i);
  if (!match) return null;
  const text = match[1].trim();
  return text.length > 0 ? text : null;
}

export function parseExtraPathLine(line: string): string | null {
  const trimmed = stripMarkdownFormatting(line);
  const match = trimmed.match(/^дод\.\s*шлях\s*:\s*(.+)$/i);
  if (!match) return null;
  const cleaned = cleanNetworkPathLine(match[1]);
  return cleaned.length > 0 ? cleaned : null;
}

export function formatCurrencyUah(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  const formatted = rounded.toLocaleString('uk-UA', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
  return `${formatted} ₴`;
}

export function parseOrderDayMarkdown(
  fileName: string,
  content: string,
  sectionRules: ParserSectionRules = DEFAULT_SECTION_RULES
): DayRecord {
  const cleanFileName = fileName.trim();
  const date = cleanFileName.replace(/\.md$/i, '');
  const lines = content.split(/\r?\n/);

  const ordersHeaderSet = new Set(
    sectionRules.ordersHeaders.map(normalizeSectionRule).filter(Boolean)
  );
  const defectsHeaderSet = new Set(
    sectionRules.defectsHeaders.map(normalizeSectionRule).filter(Boolean)
  );
  const ignoredNormalized = sectionRules.ignoredHeaders
    .map(normalizeSectionRule)
    .filter(Boolean);

  const orders: OrderEntry[] = [];
  const defects: OrderEntry[] = [];
  const warnings: ParseWarning[] = [];
  let warningCounter = 0;
  const keyCounts = new Map<string, number>();

  const pushWarning = (
    kind: ParseWarningKind,
    lineNumber: number | null,
    reason: string,
    rawLine: string | null,
    candidateEntries?: OrderEntry[]
  ): ParseWarning => {
    warningCounter += 1;
    const baseKey = `${cleanFileName}::${kind}::${(rawLine ?? reason).trim()}`;
    const seenCount = (keyCounts.get(baseKey) ?? 0) + 1;
    keyCounts.set(baseKey, seenCount);
    const stableKey = seenCount === 1 ? baseKey : `${baseKey}#${seenCount}`;

    const warning: ParseWarning = {
      id: `${date}-warn-${warningCounter}`,
      key: stableKey,
      kind,
      fileName: cleanFileName,
      date,
      lineNumber,
      reason,
      rawLine,
      ...(candidateEntries ? { candidateEntries } : {}),
    };
    warnings.push(warning);
    return warning;
  };

  type SectionMode = 'none' | 'orders' | 'defects' | 'ignored';
  let section: SectionMode = 'none';
  let inLunchBlock = false;
  let currentEntry: OrderEntry | null = null;
  let expectingNetworkPath = false;
  let entryCounter = 0;

  let currentUnknownHeading: {
    lineNumber: number;
    rawLine: string;
    warning: ParseWarning | null;
  } | null = null;
  const typoCandidateHeadings: { lineNumber: number; rawLine: string }[] = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNumber = idx + 1;
    const trimmed = lines[idx].trim();

    // Level 1–4 headings switch or reset the active section
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      currentEntry = null;
      expectingNetworkPath = false;
      inLunchBlock = false;
      const headingLevel = headingMatch[1].length;
      const headingTitle = headingMatch[2];

      if (headingLevel === 4) {
        const normalized = stripMarkdownFormatting(headingTitle).toLowerCase();
        if (ordersHeaderSet.has(normalized)) {
          section = 'orders';
          currentUnknownHeading = null;
        } else if (defectsHeaderSet.has(normalized)) {
          section = 'defects';
          currentUnknownHeading = null;
        } else if (matchesIgnoredHeader(normalized, ignoredNormalized)) {
          section = 'ignored';
          inLunchBlock = true;
          currentUnknownHeading = null;
        } else {
          section = 'ignored';
          if (!KNOWN_NON_ORDER_SECTIONS.has(normalized)) {
            currentUnknownHeading = {
              lineNumber,
              rawLine: trimmed,
              warning: null,
            };
            if (isLikelySectionTypo(normalized)) {
              typoCandidateHeadings.push({ lineNumber, rawLine: trimmed });
            }
          } else {
            currentUnknownHeading = null;
          }
        }
      } else {
        section = 'none';
        currentUnknownHeading = null;
      }
      continue;
    }

    // Level 5–6 headings represent individual order/defect entries or ignored blocks (e.g. ##### Обід)
    const entryMatch = trimmed.match(/^#{5,6}\s+(.+)$/);
    if (entryMatch) {
      const entryTitle = entryMatch[1];
      const normalizedEntryTitle = stripMarkdownFormatting(entryTitle).toLowerCase();

      if (matchesIgnoredHeader(normalizedEntryTitle, ignoredNormalized)) {
        // Explicitly ignore configured ignored block headers (e.g. ##### Обід) and all following lines until next #### or EOF
        section = 'ignored';
        inLunchBlock = true;
        currentUnknownHeading = null;
        currentEntry = null;
        expectingNetworkPath = false;
        continue;
      }

      if (inLunchBlock) {
        currentEntry = null;
        expectingNetworkPath = false;
        continue;
      }

      if (section !== 'orders' && section !== 'defects') {
        if (currentUnknownHeading) {
          if (!currentUnknownHeading.warning) {
            currentUnknownHeading.warning = pushWarning(
              'unknown_section',
              currentUnknownHeading.lineNumber,
              'Нерозпізнаний заголовок секції містить записи (#####)',
              currentUnknownHeading.rawLine,
              []
            );
          }
          const parsed = parseOrderEntryHeader(entryTitle);
          entryCounter += 1;
          const candidateEntry: OrderEntry = {
            id: `${date}-candidate-${entryCounter}-${parsed.orderNumber}`,
            date,
            fileName: cleanFileName,
            lineNumber,
            orderNumber: parsed.orderNumber,
            subIndex: parsed.subIndex,
            rawTitle: parsed.rawTitle,
            client: parsed.client,
            time: parsed.time,
            networkPath: null,
            amount: null,
            note: null,
            extraPath: null,
            isDefect: false,
          };
          currentUnknownHeading.warning.candidateEntries?.push(candidateEntry);
          currentEntry = candidateEntry;
          expectingNetworkPath = true;
          continue;
        }
        currentEntry = null;
        expectingNetworkPath = false;
        continue;
      }

      const parsed = parseOrderEntryHeader(entryTitle);
      entryCounter += 1;
      const isDefect = section === 'defects';

      const entry: OrderEntry = {
        id: `${date}-${isDefect ? 'defect' : 'order'}-${entryCounter}-${parsed.orderNumber}`,
        date,
        fileName: cleanFileName,
        lineNumber,
        orderNumber: parsed.orderNumber,
        subIndex: parsed.subIndex,
        rawTitle: parsed.rawTitle,
        client: parsed.client,
        time: parsed.time,
        networkPath: null,
        amount: null,
        note: null,
        extraPath: null,
        isDefect,
      };

      if (!parsed.hasValidOrderNumber) {
        pushWarning(
          'invalid_entry_format',
          lineNumber,
          'Запис не починається з числового номера замовлення',
          trimmed,
          [entry]
        );
        currentEntry = entry;
        expectingNetworkPath = true;
        continue;
      }

      if (isDefect) {
        defects.push(entry);
      } else {
        orders.push(entry);
      }

      currentEntry = entry;
      expectingNetworkPath = true;
      continue;
    }

    // Capture networkPath and/or "Сума: ... ₴" lines under a #####/###### entry
    if (currentEntry !== null && !inLunchBlock) {
      if (trimmed.length === 0) {
        continue;
      }
      if (trimmed === '---' || trimmed === '***') {
        expectingNetworkPath = false;
        continue;
      }
      const parsedAmount = parseAmountLine(trimmed);
      if (parsedAmount !== null) {
        currentEntry.amount = parsedAmount;
        expectingNetworkPath = false;
        continue;
      }
      const parsedNote = parseNoteLine(trimmed);
      if (parsedNote !== null) {
        currentEntry.note = currentEntry.note
          ? `${currentEntry.note}\n${parsedNote}`
          : parsedNote;
        expectingNetworkPath = false;
        continue;
      }
      const parsedExtraPath = parseExtraPathLine(trimmed);
      if (parsedExtraPath !== null) {
        currentEntry.extraPath = parsedExtraPath;
        expectingNetworkPath = false;
        continue;
      }
      if (expectingNetworkPath) {
        currentEntry.networkPath = cleanNetworkPathLine(trimmed);
        expectingNetworkPath = false;
      }
    }
  }

  // Flag likely typo headings if no valid orders or defects were parsed,
  // but silently ignore empty daily templates (e.g. #### Замовлення / #### Брак / ##### Обід with no entries).
  if (orders.length === 0 && defects.length === 0) {
    const warnedLines = new Set(warnings.map((w) => w.lineNumber));
    for (const typo of typoCandidateHeadings) {
      if (!warnedLines.has(typo.lineNumber)) {
        pushWarning(
          'section_typo',
          typo.lineNumber,
          'Можлива одруківка в заголовку секції замовлень або браку',
          typo.rawLine
        );
      }
    }
  }

  const uniqueOrderNumbers = new Set(orders.map((order) => order.orderNumber));

  return {
    date,
    fileName: cleanFileName,
    orders,
    defects,
    uniqueOrderCount: uniqueOrderNumbers.size,
    positionCount: orders.length,
    warnings,
  };
}

export function formatOrderCode(entry: Pick<OrderEntry, 'orderNumber' | 'subIndex'>): string {
  return entry.subIndex ? `${entry.orderNumber}_${entry.subIndex}` : entry.orderNumber;
}

export function formatPluralUk(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) {
    return `${count} ${many}`;
  }
  if (mod10 === 1) {
    return `${count} ${one}`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `${count} ${few}`;
  }
  return `${count} ${many}`;
}

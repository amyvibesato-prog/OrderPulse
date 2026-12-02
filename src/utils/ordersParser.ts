import type { DayRecord, OrderEntry, ParseWarning } from '../types/orders';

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

function isOrdersSectionHeader(title: string): boolean {
  const normalized = stripMarkdownFormatting(title).toLowerCase();
  return normalized === 'замовлення' || normalized === 'закриті замовлення';
}

function isDefectsSectionHeader(title: string): boolean {
  const normalized = stripMarkdownFormatting(title).toLowerCase();
  return normalized === 'брак';
}

function isLunchEntryHeader(title: string): boolean {
  const normalized = stripMarkdownFormatting(title).toLowerCase();
  return normalized === 'обід' || /^обід(?:\s*\(.*\))?$/.test(normalized);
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

export function parseOrderDayMarkdown(fileName: string, content: string): DayRecord {
  const cleanFileName = fileName.trim();
  const date = cleanFileName.replace(/\.md$/i, '');
  const lines = content.split(/\r?\n/);

  const orders: OrderEntry[] = [];
  const defects: OrderEntry[] = [];
  const warnings: ParseWarning[] = [];
  let warningCounter = 0;

  const pushWarning = (
    lineNumber: number | null,
    reason: string,
    rawLine: string | null
  ) => {
    warningCounter += 1;
    warnings.push({
      id: `${date}-warn-${warningCounter}`,
      fileName: cleanFileName,
      date,
      lineNumber,
      reason,
      rawLine,
    });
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
    warned: boolean;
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
        if (isOrdersSectionHeader(headingTitle)) {
          section = 'orders';
          currentUnknownHeading = null;
        } else if (isDefectsSectionHeader(headingTitle)) {
          section = 'defects';
          currentUnknownHeading = null;
        } else {
          section = 'ignored';
          const normalized = stripMarkdownFormatting(headingTitle).toLowerCase();
          if (!KNOWN_NON_ORDER_SECTIONS.has(normalized)) {
            currentUnknownHeading = {
              lineNumber,
              rawLine: trimmed,
              warned: false,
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

    // Level 5 headings represent individual order/defect entries or ##### Обід
    const entryMatch = trimmed.match(/^#{5}\s+(.+)$/);
    if (entryMatch) {
      const entryTitle = entryMatch[1];

      if (isLunchEntryHeader(entryTitle)) {
        // Explicitly ignore ##### Обід and all following lines until next #### or EOF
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
        if (currentUnknownHeading && !currentUnknownHeading.warned) {
          currentUnknownHeading.warned = true;
          pushWarning(
            currentUnknownHeading.lineNumber,
            'Нерозпізнаний заголовок секції містить записи (#####)',
            currentUnknownHeading.rawLine
          );
        }
        currentEntry = null;
        expectingNetworkPath = false;
        continue;
      }

      const parsed = parseOrderEntryHeader(entryTitle);
      if (!parsed.hasValidOrderNumber) {
        pushWarning(
          lineNumber,
          'Запис не починається з числового номера замовлення',
          trimmed
        );
      }

      entryCounter += 1;
      const isDefect = section === 'defects';

      const entry: OrderEntry = {
        id: `${date}-${isDefect ? 'defect' : 'order'}-${entryCounter}-${parsed.orderNumber}`,
        date,
        orderNumber: parsed.orderNumber,
        subIndex: parsed.subIndex,
        rawTitle: parsed.rawTitle,
        client: parsed.client,
        time: parsed.time,
        networkPath: null,
        isDefect,
      };

      if (isDefect) {
        defects.push(entry);
      } else {
        orders.push(entry);
      }

      currentEntry = entry;
      expectingNetworkPath = true;
      continue;
    }

    // Capture the first non-empty line under a ##### entry as networkPath
    if (
      expectingNetworkPath &&
      currentEntry !== null &&
      (section === 'orders' || section === 'defects')
    ) {
      if (trimmed.length === 0) {
        continue;
      }
      if (trimmed === '---' || trimmed === '***') {
        expectingNetworkPath = false;
        continue;
      }
      currentEntry.networkPath = cleanNetworkPathLine(trimmed);
      expectingNetworkPath = false;
    }
  }

  // Flag likely typo headings or completely unparsed non-empty daily files
  if (orders.length === 0 && defects.length === 0) {
    const warnedLines = new Set(warnings.map((w) => w.lineNumber));
    for (const typo of typoCandidateHeadings) {
      if (!warnedLines.has(typo.lineNumber)) {
        pushWarning(
          typo.lineNumber,
          'Можлива одруківка в заголовку секції замовлень або браку',
          typo.rawLine
        );
      }
    }

    if (content.trim().length > 0 && warnings.length === 0) {
      pushWarning(
        null,
        'Файл не порожній, але не містить розпізнаних замовлень або браку (перевірте заголовок #### Замовлення)',
        null
      );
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

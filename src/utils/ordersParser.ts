import type { DayRecord, OrderEntry } from '../types/orders';

const ORDER_FILE_REGEX = /^\d{4}-\d{2}-\d{2}\.md$/;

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

interface ParsedEntryHeader {
  orderNumber: string;
  subIndex: string | null;
  client: string;
  time: string | null;
  rawTitle: string;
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
    };
  }

  return {
    orderNumber: work,
    subIndex: null,
    client: '',
    time,
    rawTitle: cleaned,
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

  type SectionMode = 'none' | 'orders' | 'defects' | 'ignored';
  let section: SectionMode = 'none';
  let currentEntry: OrderEntry | null = null;
  let expectingNetworkPath = false;
  let entryCounter = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // Level 1–4 headings switch or reset the active section
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      currentEntry = null;
      expectingNetworkPath = false;
      const headingLevel = headingMatch[1].length;
      const headingTitle = headingMatch[2];

      if (headingLevel === 4) {
        if (isOrdersSectionHeader(headingTitle)) {
          section = 'orders';
        } else if (isDefectsSectionHeader(headingTitle)) {
          section = 'defects';
        } else {
          section = 'ignored';
        }
      } else {
        section = 'none';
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
        currentEntry = null;
        expectingNetworkPath = false;
        continue;
      }

      if (section !== 'orders' && section !== 'defects') {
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

  const uniqueOrderNumbers = new Set(orders.map((order) => order.orderNumber));

  return {
    date,
    fileName: cleanFileName,
    orders,
    defects,
    uniqueOrderCount: uniqueOrderNumbers.size,
    positionCount: orders.length,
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

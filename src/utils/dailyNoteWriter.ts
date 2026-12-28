export type CaptureTarget = 'orders' | 'defects';

export const DAILY_NOTE_TEMPLATE = [
  '#### Замовлення',
  '',
  '',
  '',
  '',
  '',
  '#### Брак',
  '',
  '',
  '',
  '##### Обід',
  'Сума яка є на даний момент - ',
  '',
  'Чи брав сьогодні обід - ',
  '',
].join('\n');

export function formatAmountForMarkdown(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `Сума: ${rounded} ₴`;
}

export function formatNoteForMarkdown(note: string): string {
  const normalized = note
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ');
  return `Нотатка: ${normalized}`;
}

export function formatExtraPathForMarkdown(extraPath: string): string {
  return `Дод. шлях: ${extraPath.trim()}`;
}

export function buildCapturedOrderEntries(
  folderPath: string,
  modTime: string,
  numbers: string[]
): { number: string; headingTitle: string; folderPath: string }[] {
  const cleanedPath = folderPath.trim().replace(/[\\/]+$/, '');
  const segments = cleanedPath.split(/[\\/]/);
  const folderName = segments[segments.length - 1] || cleanedPath;

  const firstUnderscore = folderName.indexOf('_');
  const order = firstUnderscore >= 0 ? folderName.slice(0, firstUnderscore) : folderName;
  const rest = firstUnderscore >= 0 ? folderName.slice(firstUnderscore + 1) : '';

  const items: { number: string; headingTitle: string; folderPath: string }[] = [];
  for (const n of numbers) {
    const cleanNum = n.trim();
    if (!cleanNum) continue;
    let newName: string;
    if (rest.startsWith(`${cleanNum}_`)) {
      newName = folderName;
    } else {
      newName = rest ? `${order}_${cleanNum}_${rest}` : `${order}_${cleanNum}`;
    }
    items.push({
      number: cleanNum,
      headingTitle: `${newName} (${modTime})`,
      folderPath: cleanedPath,
    });
  }
  return items;
}

export function buildCapturedOrderBlocks(
  folderPath: string,
  modTime: string,
  numbers: string[],
  amountsByIndex?: (number | null)[],
  extraPath?: string | null
): string {
  const items = buildCapturedOrderEntries(folderPath, modTime, numbers);
  const blocks: string[] = [];
  const cleanedExtraPath =
    typeof extraPath === 'string' && extraPath.trim().length > 0
      ? extraPath.trim().replace(/[\\/]+$/, '')
      : null;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const amt = amountsByIndex?.[i];
    const lines = [`##### ${item.headingTitle}`, item.folderPath];
    if (typeof amt === 'number' && Number.isFinite(amt) && amt >= 0) {
      lines.push(formatAmountForMarkdown(amt));
    }
    if (cleanedExtraPath) {
      lines.push(formatExtraPathForMarkdown(cleanedExtraPath));
    }
    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n');
}

function normalizeHeading(text: string): string {
  return text.replace(/\*\*/g, '').replace(/__/g, '').trim().toLowerCase();
}

function isOrdersHeadingLine(trimmed: string): boolean {
  const m = trimmed.match(/^####\s+(.+)$/);
  if (!m) return false;
  const norm = normalizeHeading(m[1]);
  return norm === 'замовлення' || norm === 'закриті замовлення';
}

function isDefectsHeadingLine(trimmed: string): boolean {
  const m = trimmed.match(/^####\s+(.+)$/);
  if (!m) return false;
  return normalizeHeading(m[1]) === 'брак';
}

function isLunchHeadingLine(trimmed: string): boolean {
  const m = trimmed.match(/^#{4,5}\s+(.+)$/);
  if (!m) return false;
  return /^обід(?:$|\s|[:(\-—–])/.test(normalizeHeading(m[1]));
}

function isSectionBoundaryLine(trimmed: string): boolean {
  if (/^#{1,4}\s+.+$/.test(trimmed)) return true;
  if (isLunchHeadingLine(trimmed)) return true;
  return false;
}

export function insertBlockIntoDailyMarkdown(
  existingContent: string,
  target: CaptureTarget,
  blockText: string
): string {
  const cleanBlock = blockText.trim();
  if (!cleanBlock) return existingContent;

  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);
  const blockLines = cleanBlock.split(/\r?\n/);

  const matchStart =
    target === 'orders' ? isOrdersHeadingLine : isDefectsHeadingLine;

  let sectionStartIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (matchStart(lines[i].trim())) {
      sectionStartIdx = i;
      break;
    }
  }

  if (sectionStartIdx === -1) {
    const header = target === 'orders' ? '#### Замовлення' : '#### Брак';
    if (target === 'orders') {
      const prefix = [header, ...blockLines, '', ''];
      return [...prefix, ...lines].join(eol);
    }
    const lunchIdx = lines.findIndex((l) => isLunchHeadingLine(l.trim()));
    if (lunchIdx >= 0) {
      const before = lines.slice(0, lunchIdx);
      const after = lines.slice(lunchIdx);
      return [...before, header, ...blockLines, '', '', ...after].join(eol);
    }
    return [...lines, '', header, ...blockLines, ''].join(eol);
  }

  let sectionEndIdx = lines.length;
  for (let i = sectionStartIdx + 1; i < lines.length; i += 1) {
    if (isSectionBoundaryLine(lines[i].trim())) {
      sectionEndIdx = i;
      break;
    }
  }

  // Find the last non-empty line inside the target section
  let lastContentIdx = sectionStartIdx;
  for (let i = sectionEndIdx - 1; i > sectionStartIdx; i -= 1) {
    if (lines[i].trim().length > 0) {
      lastContentIdx = i;
      break;
    }
  }

  const before = lines.slice(0, lastContentIdx + 1);
  const after = lines.slice(sectionEndIdx);

  const betweenBeforeAndBlock = lastContentIdx === sectionStartIdx ? [] : [''];
  const betweenBlockAndAfter = after.length > 0 ? ['', ''] : [''];

  return [
    ...before,
    ...betweenBeforeAndBlock,
    ...blockLines,
    ...betweenBlockAndAfter,
    ...after,
  ].join(eol);
}

export type EntryMutationRequest =
  | {
      action: 'set-amount';
      fileName: string;
      lineNumber?: number;
      rawTitle: string;
      amount: number | null;
    }
  | {
      action: 'set-note';
      fileName: string;
      lineNumber?: number;
      rawTitle: string;
      note: string | null;
      extraPath: string | null;
    }
  | {
      action: 'edit';
      fileName: string;
      lineNumber?: number;
      rawTitle: string;
      newTitle: string;
      newNetworkPath: string | null;
      newAmount: number | null;
    }
  | {
      action: 'delete';
      fileName: string;
      lineNumber?: number;
      rawTitle: string;
    };

function isEntryHeadingLine(trimmed: string): boolean {
  return /^#{5,6}\s+.+$/.test(trimmed);
}

function isAmountMarkdownLine(trimmed: string): boolean {
  const stripped = trimmed.replace(/\*\*/g, '').replace(/__/g, '').trim();
  return /^сума\s*[:\-–—]\s*[\d\s.,]+\s*(?:₴|грн\.?)?$/i.test(stripped);
}

function isNoteMarkdownLine(trimmed: string): boolean {
  const stripped = trimmed.replace(/\*\*/g, '').replace(/__/g, '').trim();
  return /^нотатка\s*:/i.test(stripped);
}

function isExtraPathMarkdownLine(trimmed: string): boolean {
  const stripped = trimmed.replace(/\*\*/g, '').replace(/__/g, '').trim();
  return /^дод\.\s*шлях\s*:/i.test(stripped);
}

function findEntryHeaderIndex(
  lines: string[],
  rawTitle: string,
  lineNumber?: number
): number {
  const normTarget = normalizeHeading(rawTitle);

  if (typeof lineNumber === 'number' && lineNumber >= 1 && lineNumber <= lines.length) {
    const idx = lineNumber - 1;
    const m = lines[idx].trim().match(/^#{5,6}\s+(.+)$/);
    if (m && normalizeHeading(m[1]) === normTarget) {
      return idx;
    }
  }

  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].trim().match(/^#{5,6}\s+(.+)$/);
    if (m && normalizeHeading(m[1]) === normTarget) {
      return i;
    }
  }

  return -1;
}

export function mutateOrderEntryInMarkdown(
  existingContent: string,
  mutation: EntryMutationRequest
): { ok: true; content: string } | { ok: false; error: string } {
  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);

  const headerIdx = findEntryHeaderIndex(lines, mutation.rawTitle, mutation.lineNumber);
  if (headerIdx === -1) {
    return { ok: false, error: 'Не вдалося знайти запис у файлі нотатки.' };
  }

  const headerMatch = lines[headerIdx].trim().match(/^(#{5,6})\s+(.+)$/);
  const hashes = headerMatch ? headerMatch[1] : '#####';

  // Find end of this entry block (next heading or EOF)
  let blockEndIdx = lines.length;
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const t = lines[i].trim();
    if (isSectionBoundaryLine(t) || isEntryHeadingLine(t)) {
      blockEndIdx = i;
      break;
    }
  }

  // Locate non-empty body lines inside [headerIdx + 1 .. blockEndIdx)
  let pathLineIdx = -1;
  let amountLineIdx = -1;
  const noteLineIndices: number[] = [];
  let extraPathLineIdx = -1;
  for (let i = headerIdx + 1; i < blockEndIdx; i += 1) {
    const t = lines[i].trim();
    if (!t || t === '---' || t === '***') continue;
    if (isAmountMarkdownLine(t)) {
      if (amountLineIdx === -1) amountLineIdx = i;
    } else if (isNoteMarkdownLine(t)) {
      noteLineIndices.push(i);
    } else if (isExtraPathMarkdownLine(t)) {
      if (extraPathLineIdx === -1) extraPathLineIdx = i;
    } else if (pathLineIdx === -1) {
      pathLineIdx = i;
    }
  }

  if (mutation.action === 'delete') {
    const nextLines = [...lines.slice(0, headerIdx), ...lines.slice(blockEndIdx)];
    return { ok: true, content: nextLines.join(eol) };
  }

  if (mutation.action === 'set-amount') {
    const nextLines = [...lines];
    const hasAmount =
      typeof mutation.amount === 'number' &&
      Number.isFinite(mutation.amount) &&
      mutation.amount >= 0;

    if (amountLineIdx !== -1) {
      if (hasAmount) {
        nextLines[amountLineIdx] = formatAmountForMarkdown(mutation.amount!);
      } else {
        nextLines.splice(amountLineIdx, 1);
      }
    } else if (hasAmount) {
      const insertAt = pathLineIdx !== -1 ? pathLineIdx + 1 : headerIdx + 1;
      nextLines.splice(insertAt, 0, formatAmountForMarkdown(mutation.amount!));
    }

    return { ok: true, content: nextLines.join(eol) };
  }

  if (mutation.action === 'set-note') {
    const cleanNote = mutation.note
      ? mutation.note
          .split(/\r?\n/)
          .map((part) => part.trim())
          .filter(Boolean)
          .join(' · ')
      : '';
    const cleanExtraPath = mutation.extraPath?.trim() || '';

    const toRemove = new Set<number>(noteLineIndices);
    if (extraPathLineIdx !== -1) toRemove.add(extraPathLineIdx);

    const blockBody: string[] = [];
    for (let i = headerIdx + 1; i < blockEndIdx; i += 1) {
      if (!toRemove.has(i)) {
        blockBody.push(lines[i]);
      }
    }

    // Separate trailing blank lines so new note/extraPath sit above them
    let trailingBlankCount = 0;
    while (
      blockBody.length > 0 &&
      blockBody[blockBody.length - 1].trim() === ''
    ) {
      blockBody.pop();
      trailingBlankCount += 1;
    }

    if (cleanNote) {
      blockBody.push(formatNoteForMarkdown(cleanNote));
    }
    if (cleanExtraPath) {
      blockBody.push(formatExtraPathForMarkdown(cleanExtraPath));
    }
    for (let b = 0; b < trailingBlankCount; b += 1) {
      blockBody.push('');
    }

    const nextLines = [
      ...lines.slice(0, headerIdx + 1),
      ...blockBody,
      ...lines.slice(blockEndIdx),
    ];
    return { ok: true, content: nextLines.join(eol) };
  }

  // action === 'edit'
  const cleanTitle = mutation.newTitle.trim();
  if (!cleanTitle) {
    return { ok: false, error: 'Заголовок запису не може бути порожнім.' };
  }
  const cleanPath = mutation.newNetworkPath?.trim() || null;
  const hasAmount =
    typeof mutation.newAmount === 'number' &&
    Number.isFinite(mutation.newAmount) &&
    mutation.newAmount >= 0;

  // Preserve trailing blank lines between this entry and the next block
  let trailingBlankCount = 0;
  for (let i = blockEndIdx - 1; i > headerIdx; i -= 1) {
    if (lines[i].trim() === '') trailingBlankCount += 1;
    else break;
  }

  const rebuiltBlock: string[] = [`${hashes} ${cleanTitle}`];
  if (cleanPath) rebuiltBlock.push(cleanPath);
  if (hasAmount) rebuiltBlock.push(formatAmountForMarkdown(mutation.newAmount!));
  for (const noteIdx of noteLineIndices) {
    rebuiltBlock.push(lines[noteIdx]);
  }
  if (extraPathLineIdx !== -1) {
    rebuiltBlock.push(lines[extraPathLineIdx]);
  }
  for (let b = 0; b < trailingBlankCount; b += 1) {
    rebuiltBlock.push('');
  }

  const nextLines = [
    ...lines.slice(0, headerIdx),
    ...rebuiltBlock,
    ...lines.slice(blockEndIdx),
  ];
  return { ok: true, content: nextLines.join(eol) };
}

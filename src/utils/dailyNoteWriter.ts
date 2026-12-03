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

export function buildCapturedOrderBlocks(
  folderPath: string,
  modTime: string,
  numbers: string[]
): string {
  const cleanedPath = folderPath.trim().replace(/[\\/]+$/, '');
  const segments = cleanedPath.split(/[\\/]/);
  const folderName = segments[segments.length - 1] || cleanedPath;

  const firstUnderscore = folderName.indexOf('_');
  const order = firstUnderscore >= 0 ? folderName.slice(0, firstUnderscore) : folderName;
  const rest = firstUnderscore >= 0 ? folderName.slice(firstUnderscore + 1) : '';

  const blocks: string[] = [];
  for (const n of numbers) {
    const cleanNum = n.trim();
    if (!cleanNum) continue;
    let newName: string;
    if (rest.startsWith(`${cleanNum}_`)) {
      newName = folderName;
    } else {
      newName = rest ? `${order}_${cleanNum}_${rest}` : `${order}_${cleanNum}`;
    }
    blocks.push(`##### ${newName} (${modTime})\n${cleanedPath}`);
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

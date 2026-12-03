import type { RawOrderFile } from '../types/desktopBridge';
import type { DayRecord, ParserSectionRules } from '../types/orders';
import { isValidOrderFileName, parseOrderDayMarkdown } from '../utils/ordersParser';

export interface OrdersSourceAdapter {
  getSourceLabel(): string;
  pickFolder(): Promise<boolean>;
  loadAllRawFiles(): Promise<RawOrderFile[]>;
  loadAllDays(sectionRules?: ParserSectionRules): Promise<DayRecord[]>;
}

interface DirectoryFileEntry {
  name: string;
  getFile(): Promise<File>;
  kind: 'file';
}

interface DirectoryDirEntry {
  name: string;
  kind: 'directory';
  values(): AsyncIterable<DirectoryFileEntry | DirectoryDirEntry>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<DirectoryDirEntry>;
}

const IGNORED_DIRS = new Set(['.obsidian', '.trash', '.git', 'node_modules']);

async function collectFilesFromHandle(
  dirHandle: DirectoryDirEntry,
  depth = 0
): Promise<File[]> {
  if (depth > 4) return [];
  const collected: File[] = [];

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      if (isValidOrderFileName(entry.name)) {
        collected.push(await entry.getFile());
      }
    } else if (entry.kind === 'directory') {
      if (!entry.name.startsWith('.') && !IGNORED_DIRS.has(entry.name)) {
        const nested = await collectFilesFromHandle(entry, depth + 1);
        collected.push(...nested);
      }
    }
  }

  return collected;
}

function pickFolderViaInput(): Promise<{ label: string; files: File[] } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('focus', onWindowFocus);
      input.remove();
    };

    const finish = (result: { label: string; files: File[] } | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onWindowFocus = () => {
      // Fallback when browser does not emit cancel event on file dialog dismissal
      window.setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish(null);
        }
      }, 350);
    };

    input.addEventListener('change', () => {
      const allFiles = input.files ? Array.from(input.files) : [];
      if (allFiles.length === 0) {
        finish(null);
        return;
      }

      const firstRel = allFiles[0].webkitRelativePath || '';
      const rootName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Замовлення';
      const matchingFiles = allFiles.filter((file) => {
        const rel = file.webkitRelativePath || file.name;
        const segments = rel.split('/');
        const hasIgnoredDir = segments.some(
          (seg, idx) => idx < segments.length - 1 && (seg.startsWith('.') || IGNORED_DIRS.has(seg))
        );
        return !hasIgnoredDir && isValidOrderFileName(file.name);
      });

      finish({ label: rootName, files: matchingFiles });
    });

    input.addEventListener('cancel', () => {
      finish(null);
    });

    document.body.appendChild(input);
    window.addEventListener('focus', onWindowFocus);
    input.click();
  });
}

export class FileSystemSourceAdapter implements OrdersSourceAdapter {
  private dirHandle: DirectoryDirEntry | null = null;
  private cachedFiles: File[] | null = null;
  private sourceLabel = 'Папку не обрано';

  getSourceLabel(): string {
    return this.sourceLabel;
  }

  async pickFolder(): Promise<boolean> {
    const pickerWindow = window as DirectoryPickerWindow;

    if (typeof pickerWindow.showDirectoryPicker === 'function') {
      try {
        const handle = await pickerWindow.showDirectoryPicker({ mode: 'read' });
        this.dirHandle = handle;
        this.cachedFiles = null;
        this.sourceLabel = handle.name || 'Замовлення';
        return true;
      } catch (err) {
        const errorName = err instanceof Error ? err.name : '';
        if (errorName === 'AbortError') {
          return false;
        }
        // SecurityError / NotAllowedError in iframe -> fallback to webkitdirectory input
      }
    }

    const fallbackResult = await pickFolderViaInput();
    if (!fallbackResult) {
      return false;
    }

    this.dirHandle = null;
    this.cachedFiles = fallbackResult.files;
    this.sourceLabel = fallbackResult.label;
    return true;
  }

  async loadAllRawFiles(): Promise<RawOrderFile[]> {
    let files: File[] = [];

    if (this.dirHandle) {
      files = await collectFilesFromHandle(this.dirHandle);
    } else if (this.cachedFiles) {
      files = this.cachedFiles;
    }

    return Promise.all(
      files.map(async (file) => ({
        fileName: file.name,
        content: await file.text(),
      }))
    );
  }

  async loadAllDays(sectionRules?: ParserSectionRules): Promise<DayRecord[]> {
    const rawFiles = await this.loadAllRawFiles();
    return rawFiles
      .map((f) => parseOrderDayMarkdown(f.fileName, f.content, sectionRules))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
}

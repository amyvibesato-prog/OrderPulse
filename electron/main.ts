import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, screen, shell, Tray } from 'electron';
import { autoUpdater } from 'electron-updater';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import type {
  AutomationConfig,
  CaptureTarget,
  CreateFoldersPayload,
  OrderEntryMutation,
  QuickCapturePayload,
  StopwatchesWindowPublicState,
  TimerOrderPrefill,
  TimersWindowPublicState,
  UpdaterState,
} from '../src/types/desktopBridge';
import {
  DAILY_NOTE_TEMPLATE,
  insertBlockIntoDailyMarkdown,
  mutateOrderEntryInMarkdown,
} from '../src/utils/dailyNoteWriter';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

interface WidgetState {
  enabled: boolean;
  x?: number;
  y?: number;
  locked: boolean;
}

interface TimersWindowState {
  alwaysOnTop: boolean;
  x?: number;
  y?: number;
  width: number;
  height: number;
}

interface OrdersConfig {
  folderPath?: string;
  quickCaptureEnabled?: boolean;
  autoCreateDailyTemplate?: boolean;
  dailyTemplatePath?: string;
  contextMenuEnabled?: boolean;
}

const ORDER_FILE_REGEX = /^\d{4}-\d{2}-\d{2}\.md$/;

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1380,
  height: 860,
  isMaximized: false,
};

const WIDGET_WIDTH = 548;
const WIDGET_HEIGHT = 280;
const TIMERS_WIDTH = 420;
const TIMERS_HEIGHT = 540;

const DEFAULT_WIDGET_STATE: WidgetState = {
  enabled: true,
  locked: false,
};

const DEFAULT_TIMERS_STATE: TimersWindowState = {
  alwaysOnTop: false,
  width: TIMERS_WIDTH,
  height: TIMERS_HEIGHT,
};

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let timersWindow: BrowserWindow | null = null;
let pendingTimerOrder: TimerOrderPrefill | null = null;
let isTimersCompact = false;
let stopwatchesWindow: BrowserWindow | null = null;
let pendingStopwatchOrder: TimerOrderPrefill | null = null;
let isStopwatchesCompact = false;
let captureWindow: BrowserWindow | null = null;
let pendingCapturePayload: QuickCapturePayload | null = null;
let createFoldersWindow: BrowserWindow | null = null;
let pendingCreateFoldersPayload: CreateFoldersPayload | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let widgetState: WidgetState = { ...DEFAULT_WIDGET_STATE };
let timersState: TimersWindowState = { ...DEFAULT_TIMERS_STATE };
let stopwatchesState: TimersWindowState = { ...DEFAULT_TIMERS_STATE };

let activeFolderPath = '';
let activeWatcher: fsSync.FSWatcher | null = null;
let watchDebounceTimer: NodeJS.Timeout | null = null;
let dailyTemplateTimer: NodeJS.Timeout | null = null;
let automationConfig: AutomationConfig = {
  quickCaptureEnabled: true,
  autoCreateDailyTemplate: true,
  dailyTemplatePath: '',
  contextMenuEnabled: false,
};

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadOrdersConfigFile(): OrdersConfig {
  try {
    const raw = fsSync.readFileSync(getOrdersConfigPath(), 'utf-8');
    return JSON.parse(raw) as OrdersConfig;
  } catch {
    return {};
  }
}

function saveOrdersConfigFile(patch: Partial<OrdersConfig>): void {
  try {
    const current = loadOrdersConfigFile();
    const next: OrdersConfig = { ...current, ...patch };
    fsSync.writeFileSync(getOrdersConfigPath(), JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore write failures
  }
}

async function getDailyTemplateContent(): Promise<string> {
  const customPath = automationConfig.dailyTemplatePath?.trim();
  if (customPath && fsSync.existsSync(customPath)) {
    try {
      const content = await fs.readFile(customPath, 'utf-8');
      if (content.length > 0) {
        return content;
      }
    } catch {
      // Fallback to built-in template
    }
  }
  return DAILY_NOTE_TEMPLATE;
}

async function ensureTodayTemplateFile(folderPath: string): Promise<{
  ok: boolean;
  fileName?: string;
  created?: boolean;
  error?: string;
}> {
  if (!folderPath || !fsSync.existsSync(folderPath)) {
    return { ok: false, error: 'Папка з нотатками замовлень недоступна.' };
  }
  const fileName = `${getTodayIsoLocal()}.md`;
  const fullPath = path.join(folderPath, fileName);
  try {
    if (fsSync.existsSync(fullPath)) {
      return { ok: true, fileName, created: false };
    }
    const templateContent = await getDailyTemplateContent();
    await fs.writeFile(fullPath, templateContent, { encoding: 'utf-8', flag: 'wx' });
    broadcastOrdersChanged();
    return { ok: true, fileName, created: true };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') {
      return { ok: true, fileName, created: false };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Не вдалося створити шаблон сьогоднішнього дня.',
    };
  }
}

const EXPLORER_SELECTED_FOLDER_PS = `
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class WinApi { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }'
$fg = [WinApi]::GetForegroundWindow().ToInt64()
$shell = New-Object -ComObject Shell.Application
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
foreach ($w in $shell.Windows()) {
  try {
    if ($w.HWND -eq $fg) {
      $items = $w.Document.SelectedItems()
      if ($items.Count -eq 1) {
        $p = $items.Item(0).Path
        if ($p -and (Test-Path -LiteralPath $p -PathType Container)) {
          Write-Output $p
          break
        }
      }
    }
  } catch {}
}
`.trim();

function getSelectedExplorerFolderPath(): Promise<string | null> {
  return new Promise((resolve) => {
    const encoded = Buffer.from(EXPLORER_SELECTED_FOLDER_PS, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      { timeout: 3000, windowsHide: true },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const cleaned = stdout.trim();
        resolve(cleaned || null);
      }
    );
  });
}

const CAPTURE_WIDTH = 460;
const CAPTURE_HEIGHT = 490;
const CAPTURE_MIN_HEIGHT = 320;
const FOLDERS_WIDTH = 460;
const FOLDERS_HEIGHT = 420;
const FOLDERS_MIN_HEIGHT = 280;

function resizeFloatingWindowHeight(
  win: BrowserWindow | null,
  requestedHeight: number,
  minHeight: number
): void {
  if (!win || win.isDestroyed()) return;
  if (typeof requestedHeight !== 'number' || !Number.isFinite(requestedHeight)) return;

  const bounds = win.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const area = display.workArea;
  const maxHeight = Math.max(minHeight, area.height - 24);
  const nextHeight = Math.ceil(
    Math.max(minHeight, Math.min(maxHeight, requestedHeight))
  );

  if (Math.abs(bounds.height - nextHeight) < 2) return;

  let nextY = bounds.y;
  if (nextY + nextHeight > area.y + area.height - 8) {
    nextY = area.y + area.height - nextHeight - 8;
  }
  nextY = Math.max(area.y + 8, Math.round(nextY));

  win.setResizable(true);
  win.setBounds({
    x: bounds.x,
    y: nextY,
    width: bounds.width,
    height: nextHeight,
  });
  win.setResizable(false);
}

function computeFloatingPositionNearCursor(
  width: number,
  height: number
): { x: number; y: number } {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const area = display.workArea;

  let x = cursor.x + 14;
  let y = cursor.y + 14;

  if (x + width > area.x + area.width - 8) {
    x = cursor.x - width - 14;
  }
  if (y + height > area.y + area.height - 8) {
    y = cursor.y - height - 14;
  }

  x = Math.max(area.x + 8, Math.min(area.x + area.width - width - 8, x));
  y = Math.max(area.y + 8, Math.min(area.y + area.height - height - 8, y));

  return { x: Math.round(x), y: Math.round(y) };
}

function showFloatingCaptureWindow(payload: QuickCapturePayload): void {
  pendingCapturePayload = payload;
  const pos = computeFloatingPositionNearCursor(CAPTURE_WIDTH, CAPTURE_HEIGHT);

  if (captureWindow && !captureWindow.isDestroyed()) {
    captureWindow.setBounds({
      x: pos.x,
      y: pos.y,
      width: CAPTURE_WIDTH,
      height: CAPTURE_HEIGHT,
    });
    if (!captureWindow.isVisible()) {
      captureWindow.show();
    }
    captureWindow.focus();
    captureWindow.webContents.send('automation:quick-capture', payload);
    return;
  }

  captureWindow = new BrowserWindow({
    x: pos.x,
    y: pos.y,
    width: CAPTURE_WIDTH,
    height: CAPTURE_HEIGHT,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#0E1014',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  captureWindow.setAlwaysOnTop(true, 'floating');

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const sep = devUrl.includes('?') ? '&' : '?';
    void captureWindow.loadURL(`${devUrl}${sep}capture=1`);
  } else {
    void captureWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      query: { capture: '1' },
    });
  }

  captureWindow.once('ready-to-show', () => {
    if (!captureWindow || captureWindow.isDestroyed()) return;
    captureWindow.show();
    captureWindow.focus();
    if (pendingCapturePayload) {
      captureWindow.webContents.send('automation:quick-capture', pendingCapturePayload);
    }
  });

  captureWindow.on('closed', () => {
    captureWindow = null;
    pendingCapturePayload = null;
  });
}

async function openQuickCaptureForFolder(
  target: CaptureTarget,
  folderPath: string
): Promise<void> {
  const cleanedPath = folderPath.trim().replace(/^"|"$/g, '');
  if (!cleanedPath || !fsSync.existsSync(cleanedPath)) return;

  let modTime: string;
  try {
    const stat = await fs.stat(cleanedPath);
    const dt = stat.mtime;
    modTime = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  } catch {
    const now = new Date();
    modTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  const folderName = path.basename(cleanedPath.replace(/[\\/]+$/, '')) || cleanedPath;
  const payload: QuickCapturePayload = {
    target,
    folderPath: cleanedPath,
    folderName,
    modTime,
  };

  showFloatingCaptureWindow(payload);
}

async function triggerQuickCapture(target: CaptureTarget): Promise<void> {
  if (!automationConfig.quickCaptureEnabled) return;
  const folderPath = await getSelectedExplorerFolderPath();
  if (!folderPath) return;
  await openQuickCaptureForFolder(target, folderPath);
}

function showFloatingCreateFoldersWindow(payload: CreateFoldersPayload): void {
  pendingCreateFoldersPayload = payload;
  const pos = computeFloatingPositionNearCursor(FOLDERS_WIDTH, FOLDERS_HEIGHT);

  if (createFoldersWindow && !createFoldersWindow.isDestroyed()) {
    createFoldersWindow.setBounds({
      x: pos.x,
      y: pos.y,
      width: FOLDERS_WIDTH,
      height: FOLDERS_HEIGHT,
    });
    if (!createFoldersWindow.isVisible()) {
      createFoldersWindow.show();
    }
    createFoldersWindow.focus();
    createFoldersWindow.webContents.send('automation:create-folders', payload);
    return;
  }

  createFoldersWindow = new BrowserWindow({
    x: pos.x,
    y: pos.y,
    width: FOLDERS_WIDTH,
    height: FOLDERS_HEIGHT,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#0E1014',
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  createFoldersWindow.setAlwaysOnTop(true, 'floating');

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const sep = devUrl.includes('?') ? '&' : '?';
    void createFoldersWindow.loadURL(`${devUrl}${sep}folders=1`);
  } else {
    void createFoldersWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      query: { folders: '1' },
    });
  }

  createFoldersWindow.once('ready-to-show', () => {
    if (!createFoldersWindow || createFoldersWindow.isDestroyed()) return;
    createFoldersWindow.show();
    createFoldersWindow.focus();
    if (pendingCreateFoldersPayload) {
      createFoldersWindow.webContents.send(
        'automation:create-folders',
        pendingCreateFoldersPayload
      );
    }
  });

  createFoldersWindow.on('closed', () => {
    createFoldersWindow = null;
    pendingCreateFoldersPayload = null;
  });
}

function openCreateFoldersForPath(folderPath: string): void {
  const cleanedPath = folderPath.trim().replace(/^"|"$/g, '');
  if (!cleanedPath || !fsSync.existsSync(cleanedPath)) return;
  const folderName = path.basename(cleanedPath.replace(/[\\/]+$/, '')) || cleanedPath;
  showFloatingCreateFoldersWindow({
    basePath: cleanedPath,
    folderName,
  });
}

type CliAction =
  | { kind: 'capture'; target: CaptureTarget; folderPath: string }
  | { kind: 'create-folders'; folderPath: string }
  | { kind: 'timers' }
  | { kind: 'stopwatches' };

function parseCliActionFromArgv(argv: string[]): CliAction | null {
  const cleanArgPath = (raw: string): string => raw.trim().replace(/^"+|"+$/g, '');

  for (const arg of argv) {
    if (arg === '--timers') {
      return { kind: 'timers' };
    }
    if (arg === '--stopwatches') {
      return { kind: 'stopwatches' };
    }
    if (arg.startsWith('--capture-orders=')) {
      const folderPath = cleanArgPath(arg.slice('--capture-orders='.length));
      if (folderPath) return { kind: 'capture', target: 'orders', folderPath };
    }
    if (arg.startsWith('--capture-defects=')) {
      const folderPath = cleanArgPath(arg.slice('--capture-defects='.length));
      if (folderPath) return { kind: 'capture', target: 'defects', folderPath };
    }
    if (arg.startsWith('--create-folders=')) {
      const folderPath = cleanArgPath(arg.slice('--create-folders='.length));
      if (folderPath) return { kind: 'create-folders', folderPath };
    }
  }

  // Fallback for separate "--flag" + positional path (Chromium may inject --flags in between)
  const positionalPaths = argv
    .slice(1)
    .filter((arg) => arg.length > 0 && !arg.startsWith('--'))
    .map(cleanArgPath)
    .filter(Boolean);
  const firstPath = positionalPaths[positionalPaths.length - 1] ?? '';
  if (firstPath) {
    if (argv.includes('--capture-orders')) {
      return { kind: 'capture', target: 'orders', folderPath: firstPath };
    }
    if (argv.includes('--capture-defects')) {
      return { kind: 'capture', target: 'defects', folderPath: firstPath };
    }
    if (argv.includes('--create-folders')) {
      return { kind: 'create-folders', folderPath: firstPath };
    }
  }

  return null;
}

function runRegCommand(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('reg.exe', args, { windowsHide: true }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function applyExplorerContextMenu(enabled: boolean): Promise<{
  ok: boolean;
  enabled: boolean;
  error?: string;
}> {
  const orderKey = 'HKCU\\Software\\Classes\\Directory\\shell\\OrderPulseAddOrder';
  const defectKey = 'HKCU\\Software\\Classes\\Directory\\shell\\OrderPulseAddDefect';
  const foldersKey = 'HKCU\\Software\\Classes\\Directory\\shell\\OrderPulseCreateFolders';
  const bgFoldersKey =
    'HKCU\\Software\\Classes\\Directory\\Background\\shell\\OrderPulseCreateFolders';

  if (!enabled) {
    try {
      await runRegCommand(['delete', orderKey, '/f']).catch(() => {});
      await runRegCommand(['delete', defectKey, '/f']).catch(() => {});
      await runRegCommand(['delete', foldersKey, '/f']).catch(() => {});
      await runRegCommand(['delete', bgFoldersKey, '/f']).catch(() => {});
      automationConfig.contextMenuEnabled = false;
      saveOrdersConfigFile({ contextMenuEnabled: false });
      return { ok: true, enabled: false };
    } catch (err) {
      return {
        ok: false,
        enabled: Boolean(automationConfig.contextMenuEnabled),
        error: err instanceof Error ? err.message : 'Не вдалося видалити пункти з меню ПКМ.',
      };
    }
  }

  if (!app.isPackaged) {
    return {
      ok: false,
      enabled: false,
      error: 'Меню ПКМ доступне лише у встановленій Windows-версії (.exe).',
    };
  }

  const exePath = process.execPath;
  const registerEntry = async (key: string, label: string, cmdArg: string) => {
    await runRegCommand(['add', key, '/ve', '/t', 'REG_SZ', '/d', label, '/f']);
    await runRegCommand([
      'add',
      key,
      '/v',
      'Icon',
      '/t',
      'REG_SZ',
      '/d',
      `"${exePath}",0`,
      '/f',
    ]);
    await runRegCommand([
      'add',
      `${key}\\command`,
      '/ve',
      '/t',
      'REG_SZ',
      '/d',
      `"${exePath}" ${cmdArg}`,
      '/f',
    ]);
  };

  try {
    await registerEntry(
      orderKey,
      'OrderPulse: Додати в Замовлення',
      '"--capture-orders=%1"'
    );
    await registerEntry(
      defectKey,
      'OrderPulse: Додати в Брак',
      '"--capture-defects=%1"'
    );
    await registerEntry(
      foldersKey,
      'OrderPulse: Створити робочі папки',
      '"--create-folders=%1"'
    );
    await registerEntry(
      bgFoldersKey,
      'OrderPulse: Створити робочі папки',
      '"--create-folders=%V"'
    );

    automationConfig.contextMenuEnabled = true;
    saveOrdersConfigFile({ contextMenuEnabled: true });
    return { ok: true, enabled: true };
  } catch (err) {
    return {
      ok: false,
      enabled: false,
      error: err instanceof Error ? err.message : 'Не вдалося додати пункти в меню ПКМ.',
    };
  }
}

function syncGlobalHotkeys(): void {
  globalShortcut.unregisterAll();
  if (!automationConfig.quickCaptureEnabled) return;

  try {
    globalShortcut.register('CommandOrControl+Alt+M', () => {
      void triggerQuickCapture('orders');
    });
    globalShortcut.register('CommandOrControl+Alt+B', () => {
      void triggerQuickCapture('defects');
    });
  } catch {
    // Ignore hotkey registration conflicts
  }
}

let updaterState: UpdaterState = {
  status: 'idle',
  currentVersion: app.getVersion(),
};

function setUpdaterState(next: Partial<UpdaterState>): UpdaterState {
  updaterState = {
    ...updaterState,
    ...next,
    currentVersion: app.getVersion(),
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:state', updaterState);
  }
  return updaterState;
}

function setupAutoUpdater(): void {
  if (!app.isPackaged) {
    setUpdaterState({ status: 'unsupported' });
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    setUpdaterState({ status: 'checking', error: undefined, progress: undefined });
  });

  autoUpdater.on('update-available', (info) => {
    setUpdaterState({
      status: 'available',
      availableVersion: info.version,
      error: undefined,
      progress: undefined,
    });
  });

  autoUpdater.on('update-not-available', () => {
    setUpdaterState({
      status: 'not-available',
      availableVersion: undefined,
      error: undefined,
      progress: undefined,
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    setUpdaterState({
      status: 'downloading',
      progress: Math.round(progressObj.percent),
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    setUpdaterState({
      status: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      error: undefined,
    });
  });

  autoUpdater.on('error', (err) => {
    setUpdaterState({
      status: 'error',
      error: err instanceof Error ? err.message : 'Помилка перевірки оновлень.',
    });
  });
}

function getIconPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(__dirname, '..', 'build', 'icon.ico');
}

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function getWidgetStatePath(): string {
  return path.join(app.getPath('userData'), 'widget-state.json');
}

function getTimersStatePath(): string {
  return path.join(app.getPath('userData'), 'timers-state.json');
}

function getStopwatchesStatePath(): string {
  return path.join(app.getPath('userData'), 'stopwatches-state.json');
}

function getOrdersConfigPath(): string {
  return path.join(app.getPath('userData'), 'config.json');
}

function isRectVisibleOnAnyDisplay(x: number, y: number, width: number, height: number): boolean {
  const displays = screen.getAllDisplays();
  return displays.some((d) => {
    const area = d.workArea;
    return (
      x < area.x + area.width - 80 &&
      x + width > area.x + 80 &&
      y < area.y + area.height - 60 &&
      y + height > area.y + 40
    );
  });
}

function loadWindowState(): WindowState {
  try {
    const raw = fsSync.readFileSync(getWindowStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WindowState>;
    const width =
      typeof parsed.width === 'number' && parsed.width >= 1024
        ? parsed.width
        : DEFAULT_WINDOW_STATE.width;
    const height =
      typeof parsed.height === 'number' && parsed.height >= 640
        ? parsed.height
        : DEFAULT_WINDOW_STATE.height;

    let x = typeof parsed.x === 'number' ? parsed.x : undefined;
    let y = typeof parsed.y === 'number' ? parsed.y : undefined;
    if (x !== undefined && y !== undefined && !isRectVisibleOnAnyDisplay(x, y, width, height)) {
      x = undefined;
      y = undefined;
    }

    return {
      x,
      y,
      width,
      height,
      isMaximized: Boolean(parsed.isMaximized),
    };
  } catch {
    return { ...DEFAULT_WINDOW_STATE };
  }
}

function saveWindowState(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  const state: WindowState = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    isMaximized,
  };
  try {
    fsSync.writeFileSync(getWindowStatePath(), JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore write errors
  }
}

function loadWidgetState(): WidgetState {
  try {
    const raw = fsSync.readFileSync(getWidgetStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WidgetState>;
    let x = typeof parsed.x === 'number' ? parsed.x : undefined;
    let y = typeof parsed.y === 'number' ? parsed.y : undefined;
    if (
      x !== undefined &&
      y !== undefined &&
      !isRectVisibleOnAnyDisplay(x, y, WIDGET_WIDTH, WIDGET_HEIGHT)
    ) {
      x = undefined;
      y = undefined;
    }
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_WIDGET_STATE.enabled,
      x,
      y,
      locked: Boolean(parsed.locked),
    };
  } catch {
    return { ...DEFAULT_WIDGET_STATE };
  }
}

function saveWidgetState(): void {
  try {
    fsSync.writeFileSync(getWidgetStatePath(), JSON.stringify(widgetState, null, 2), 'utf-8');
  } catch {
    // Ignore write errors
  }
}

function loadFloatingToolState(filePath: string): TimersWindowState {
  try {
    const raw = fsSync.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<TimersWindowState>;
    const width =
      typeof parsed.width === 'number' && parsed.width >= 340
        ? parsed.width
        : DEFAULT_TIMERS_STATE.width;
    const height =
      typeof parsed.height === 'number' && parsed.height >= 360
        ? parsed.height
        : DEFAULT_TIMERS_STATE.height;
    let x = typeof parsed.x === 'number' ? parsed.x : undefined;
    let y = typeof parsed.y === 'number' ? parsed.y : undefined;
    if (x !== undefined && y !== undefined && !isRectVisibleOnAnyDisplay(x, y, width, height)) {
      x = undefined;
      y = undefined;
    }
    return {
      alwaysOnTop: Boolean(parsed.alwaysOnTop),
      x,
      y,
      width,
      height,
    };
  } catch {
    return { ...DEFAULT_TIMERS_STATE };
  }
}

function saveFloatingToolState(filePath: string, state: TimersWindowState): void {
  try {
    fsSync.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore write errors
  }
}

function loadTimersState(): TimersWindowState {
  return loadFloatingToolState(getTimersStatePath());
}

function saveTimersState(): void {
  saveFloatingToolState(getTimersStatePath(), timersState);
}

function loadStopwatchesState(): TimersWindowState {
  return loadFloatingToolState(getStopwatchesStatePath());
}

function saveStopwatchesState(): void {
  saveFloatingToolState(getStopwatchesStatePath(), stopwatchesState);
}

function saveFolderPath(folderPath: string): void {
  saveOrdersConfigFile({ folderPath });
}

function broadcastOrdersChanged(): void {
  for (const win of [mainWindow, widgetWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('orders:changed');
    }
  }
}

function stopWatcher(): void {
  if (watchDebounceTimer) {
    clearTimeout(watchDebounceTimer);
    watchDebounceTimer = null;
  }
  if (activeWatcher) {
    try {
      activeWatcher.close();
    } catch {
      // Ignore
    }
    activeWatcher = null;
  }
}

function startWatcher(folderPath: string): void {
  stopWatcher();
  if (!fsSync.existsSync(folderPath)) return;

  try {
    activeWatcher = fsSync.watch(folderPath, { recursive: false }, (_eventType, filename) => {
      if (!filename) return;
      const name = String(filename).trim();
      if (!ORDER_FILE_REGEX.test(name)) return;

      if (watchDebounceTimer) {
        clearTimeout(watchDebounceTimer);
      }
      watchDebounceTimer = setTimeout(() => {
        watchDebounceTimer = null;
        broadcastOrdersChanged();
      }, 400);
    });
  } catch {
    // Ignore watcher errors on unsupported drives
  }
}

async function readAllOrderFiles(
  folderPath: string
): Promise<Array<{ fileName: string; content: string }>> {
  if (!fsSync.existsSync(folderPath)) {
    return [];
  }

  let entries: fsSync.Dirent[];
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const results: Array<{ fileName: string; content: string }> = [];
  for (const entry of entries) {
    if (!entry.isFile() || !ORDER_FILE_REGEX.test(entry.name)) continue;
    try {
      const content = await fs.readFile(path.join(folderPath, entry.name), 'utf-8');
      results.push({ fileName: entry.name, content });
    } catch {
      // Skip unreadable file
    }
  }

  return results;
}

function getCurrentWidgetPublicState(): { visible: boolean; locked: boolean } {
  const visible = Boolean(widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible());
  return { visible, locked: widgetState.locked };
}

function broadcastWidgetState(): void {
  const payload = getCurrentWidgetPublicState();
  for (const win of [mainWindow, widgetWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('widget:state-changed', payload);
    }
  }
  updateTrayMenu();
}

function loadAppUrl(win: BrowserWindow, hash?: string): void {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(hash ? `${devUrl}#${hash}` : devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    void win.loadFile(indexPath, hash ? { hash } : undefined);
  }
}

function createMainWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }

  const state = loadWindowState();
  const iconPath = getIconPath();

  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 1024,
    minHeight: 640,
    frame: false,
    backgroundColor: '#050505',
    autoHideMenuBar: true,
    show: false,
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    if (state.isMaximized) {
      win.maximize();
    }
    win.show();
  });

  win.on('close', (event) => {
    saveWindowState(win);
    // Keep app alive in tray while widget or background watcher runs
    if (!isQuitting && tray) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  loadAppUrl(win);
  return win;
}

function createWidgetWindow(): BrowserWindow {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.showInactive();
    widgetState.enabled = true;
    saveWidgetState();
    broadcastWidgetState();
    return widgetWindow;
  }

  const primaryWorkArea = screen.getPrimaryDisplay().workArea;
  const defaultX = primaryWorkArea.x + primaryWorkArea.width - WIDGET_WIDTH - 24;
  const defaultY = primaryWorkArea.y + primaryWorkArea.height - WIDGET_HEIGHT - 24;

  const x = typeof widgetState.x === 'number' ? widgetState.x : defaultX;
  const y = typeof widgetState.y === 'number' ? widgetState.y : defaultY;

  const win = new BrowserWindow({
    x,
    y,
    width: WIDGET_WIDTH,
    height: WIDGET_HEIGHT,
    title: '',
    resizable: false,
    frame: false,
    transparent: false,
    roundedCorners: true,
    hasShadow: true,
    autoHideMenuBar: true,
    backgroundColor: '#0E1014',
    skipTaskbar: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenu(null);
  win.setMenuBarVisibility(false);

  widgetWindow = win;
  widgetState.enabled = true;
  saveWidgetState();

  win.once('ready-to-show', () => {
    win.showInactive();
    broadcastWidgetState();
  });

  win.on('moved', () => {
    if (win.isDestroyed()) return;
    const [wx, wy] = win.getPosition();
    widgetState.x = wx;
    widgetState.y = wy;
    saveWidgetState();
  });

  win.on('closed', () => {
    if (widgetWindow === win) {
      widgetWindow = null;
    }
    broadcastWidgetState();
  });

  loadAppUrl(win, 'widget');
  return win;
}

function closeWidgetWindow(): void {
  widgetState.enabled = false;
  saveWidgetState();
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.close();
  }
  broadcastWidgetState();
}

function getCurrentTimersPublicState(): TimersWindowPublicState {
  const visible = Boolean(timersWindow && !timersWindow.isDestroyed() && timersWindow.isVisible());
  return { visible, alwaysOnTop: timersState.alwaysOnTop };
}

function broadcastTimersState(): void {
  const payload = getCurrentTimersPublicState();
  for (const win of [mainWindow, timersWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('timers:state-changed', payload);
    }
  }
  updateTrayMenu();
}

function createTimersWindow(prefillOrder?: TimerOrderPrefill | null): BrowserWindow {
  if (prefillOrder) {
    pendingTimerOrder = prefillOrder;
  }

  if (timersWindow && !timersWindow.isDestroyed()) {
    if (timersWindow.isMinimized()) timersWindow.restore();
    timersWindow.setAlwaysOnTop(timersState.alwaysOnTop, 'floating');
    timersWindow.show();
    timersWindow.focus();
    if (prefillOrder) {
      timersWindow.webContents.send('timers:prefill-order', prefillOrder);
    }
    broadcastTimersState();
    return timersWindow;
  }

  const primaryWorkArea = screen.getPrimaryDisplay().workArea;
  const defaultX = primaryWorkArea.x + primaryWorkArea.width - timersState.width - 28;
  const defaultY = primaryWorkArea.y + Math.round((primaryWorkArea.height - timersState.height) / 2);

  const x = typeof timersState.x === 'number' ? timersState.x : defaultX;
  const y = typeof timersState.y === 'number' ? timersState.y : defaultY;
  const iconPath = getIconPath();

  const win = new BrowserWindow({
    x,
    y,
    width: timersState.width,
    height: timersState.height,
    minWidth: 360,
    minHeight: 380,
    title: 'Таймери — OrderPulse',
    resizable: true,
    frame: false,
    transparent: false,
    roundedCorners: true,
    hasShadow: true,
    autoHideMenuBar: true,
    backgroundColor: '#0E1014',
    alwaysOnTop: timersState.alwaysOnTop,
    show: false,
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenu(null);
  win.setMenuBarVisibility(false);
  if (timersState.alwaysOnTop) {
    win.setAlwaysOnTop(true, 'floating');
  }

  timersWindow = win;

  const persistTimersBounds = () => {
    if (win.isDestroyed()) return;
    const b = win.getBounds();
    timersState.x = b.x;
    timersState.y = b.y;
    if (!isTimersCompact) {
      timersState.width = b.width;
      timersState.height = b.height;
    }
    saveTimersState();
  };

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    win.focus();
    if (pendingTimerOrder) {
      win.webContents.send('timers:prefill-order', pendingTimerOrder);
    }
    broadcastTimersState();
  });

  win.on('moved', persistTimersBounds);
  win.on('resized', persistTimersBounds);

  win.on('closed', () => {
    if (timersWindow === win) {
      timersWindow = null;
    }
    isTimersCompact = false;
    pendingTimerOrder = null;
    broadcastTimersState();
  });

  loadAppUrl(win, 'timers');
  return win;
}

function getCurrentStopwatchesPublicState(): StopwatchesWindowPublicState {
  const visible = Boolean(
    stopwatchesWindow && !stopwatchesWindow.isDestroyed() && stopwatchesWindow.isVisible()
  );
  return { visible, alwaysOnTop: stopwatchesState.alwaysOnTop };
}

function broadcastStopwatchesState(): void {
  const payload = getCurrentStopwatchesPublicState();
  for (const win of [mainWindow, stopwatchesWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('stopwatches:state-changed', payload);
    }
  }
  updateTrayMenu();
}

function createStopwatchesWindow(prefillOrder?: TimerOrderPrefill | null): BrowserWindow {
  if (prefillOrder) {
    pendingStopwatchOrder = prefillOrder;
  }

  if (stopwatchesWindow && !stopwatchesWindow.isDestroyed()) {
    if (stopwatchesWindow.isMinimized()) stopwatchesWindow.restore();
    stopwatchesWindow.setAlwaysOnTop(stopwatchesState.alwaysOnTop, 'floating');
    stopwatchesWindow.show();
    stopwatchesWindow.focus();
    if (prefillOrder) {
      stopwatchesWindow.webContents.send('stopwatches:prefill-order', prefillOrder);
    }
    broadcastStopwatchesState();
    return stopwatchesWindow;
  }

  const primaryWorkArea = screen.getPrimaryDisplay().workArea;
  const defaultX = primaryWorkArea.x + 28;
  const defaultY =
    primaryWorkArea.y + Math.round((primaryWorkArea.height - stopwatchesState.height) / 2);

  const x = typeof stopwatchesState.x === 'number' ? stopwatchesState.x : defaultX;
  const y = typeof stopwatchesState.y === 'number' ? stopwatchesState.y : defaultY;
  const iconPath = getIconPath();

  const win = new BrowserWindow({
    x,
    y,
    width: stopwatchesState.width,
    height: stopwatchesState.height,
    minWidth: 360,
    minHeight: 380,
    title: 'Секундоміри — OrderPulse',
    resizable: true,
    frame: false,
    transparent: false,
    roundedCorners: true,
    hasShadow: true,
    autoHideMenuBar: true,
    backgroundColor: '#0E1014',
    alwaysOnTop: stopwatchesState.alwaysOnTop,
    show: false,
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenu(null);
  win.setMenuBarVisibility(false);
  if (stopwatchesState.alwaysOnTop) {
    win.setAlwaysOnTop(true, 'floating');
  }

  stopwatchesWindow = win;

  const persistStopwatchesBounds = () => {
    if (win.isDestroyed()) return;
    const b = win.getBounds();
    stopwatchesState.x = b.x;
    stopwatchesState.y = b.y;
    if (!isStopwatchesCompact) {
      stopwatchesState.width = b.width;
      stopwatchesState.height = b.height;
    }
    saveStopwatchesState();
  };

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    win.focus();
    if (pendingStopwatchOrder) {
      win.webContents.send('stopwatches:prefill-order', pendingStopwatchOrder);
    }
    broadcastStopwatchesState();
  });

  win.on('moved', persistStopwatchesBounds);
  win.on('resized', persistStopwatchesBounds);

  win.on('closed', () => {
    if (stopwatchesWindow === win) {
      stopwatchesWindow = null;
    }
    isStopwatchesCompact = false;
    pendingStopwatchOrder = null;
    broadcastStopwatchesState();
  });

  loadAppUrl(win, 'stopwatches');
  return win;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const isWidgetVisible = Boolean(
    widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()
  );
  const isTimersVisible = Boolean(
    timersWindow && !timersWindow.isDestroyed() && timersWindow.isVisible()
  );
  const isStopwatchesVisible = Boolean(
    stopwatchesWindow && !stopwatchesWindow.isDestroyed() && stopwatchesWindow.isVisible()
  );

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Відкрити OrderPulse',
      click: () => {
        createMainWindow();
      },
    },
    {
      label: 'Секундоміри',
      type: 'checkbox',
      checked: isStopwatchesVisible,
      click: () => {
        if (isStopwatchesVisible && stopwatchesWindow && !stopwatchesWindow.isDestroyed()) {
          stopwatchesWindow.close();
        } else {
          createStopwatchesWindow();
        }
      },
    },
    {
      label: 'Секундоміри поверх вікон',
      type: 'checkbox',
      checked: stopwatchesState.alwaysOnTop,
      click: () => {
        stopwatchesState.alwaysOnTop = !stopwatchesState.alwaysOnTop;
        saveStopwatchesState();
        if (stopwatchesWindow && !stopwatchesWindow.isDestroyed()) {
          stopwatchesWindow.setAlwaysOnTop(stopwatchesState.alwaysOnTop, 'floating');
        }
        broadcastStopwatchesState();
      },
    },
    { type: 'separator' },
    {
      label: 'Таймери',
      type: 'checkbox',
      checked: isTimersVisible,
      click: () => {
        if (isTimersVisible && timersWindow && !timersWindow.isDestroyed()) {
          timersWindow.close();
        } else {
          createTimersWindow();
        }
      },
    },
    {
      label: 'Таймери поверх вікон',
      type: 'checkbox',
      checked: timersState.alwaysOnTop,
      click: () => {
        timersState.alwaysOnTop = !timersState.alwaysOnTop;
        saveTimersState();
        if (timersWindow && !timersWindow.isDestroyed()) {
          timersWindow.setAlwaysOnTop(timersState.alwaysOnTop, 'floating');
        }
        broadcastTimersState();
      },
    },
    { type: 'separator' },
    {
      label: 'Віджет на робочому столі',
      type: 'checkbox',
      checked: isWidgetVisible,
      click: () => {
        if (isWidgetVisible) {
          closeWidgetWindow();
        } else {
          createWidgetWindow();
        }
      },
    },
    {
      label: 'Закріпити позицію віджета',
      type: 'checkbox',
      checked: widgetState.locked,
      click: () => {
        widgetState.locked = !widgetState.locked;
        saveWidgetState();
        broadcastWidgetState();
      },
    },
    { type: 'separator' },
    {
      label: 'Вихід',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray(): void {
  const iconPath = getIconPath();
  if (!fsSync.existsSync(iconPath)) return;
  tray = new Tray(iconPath);
  tray.setToolTip('OrderPulse');
  tray.on('double-click', () => {
    createMainWindow();
  });
  updateTrayMenu();
}

function applyFloatingToolCompactMode(
  win: BrowserWindow | null,
  savedState: TimersWindowState,
  compact: boolean,
  requestedHeight?: number
): void {
  if (!win || win.isDestroyed()) return;
  const bounds = win.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const area = display.workArea;

  if (compact) {
    const compactWidth = 290;
    const minH = 74;
    const maxH = Math.max(minH, Math.min(360, area.height - 24));
    const targetH =
      typeof requestedHeight === 'number' && Number.isFinite(requestedHeight)
        ? Math.ceil(Math.max(minH, Math.min(maxH, requestedHeight)))
        : Math.max(minH, Math.min(maxH, 130));
    win.setMinimumSize(250, minH);
    let nextX = bounds.x;
    let nextY = bounds.y;
    if (nextX + compactWidth > area.x + area.width - 8) {
      nextX = area.x + area.width - compactWidth - 8;
    }
    if (nextY + targetH > area.y + area.height - 8) {
      nextY = area.y + area.height - targetH - 8;
    }
    win.setBounds({
      x: Math.max(area.x + 8, Math.round(nextX)),
      y: Math.max(area.y + 8, Math.round(nextY)),
      width: compactWidth,
      height: targetH,
    });
  } else {
    win.setMinimumSize(360, 380);
    const targetW = Math.max(360, savedState.width);
    const targetH = Math.max(380, savedState.height);
    let nextX = bounds.x;
    let nextY = bounds.y;
    if (nextX + targetW > area.x + area.width - 8) {
      nextX = area.x + area.width - targetW - 8;
    }
    if (nextY + targetH > area.y + area.height - 8) {
      nextY = area.y + area.height - targetH - 8;
    }
    win.setBounds({
      x: Math.max(area.x + 8, Math.round(nextX)),
      y: Math.max(area.y + 8, Math.round(nextY)),
      width: targetW,
      height: targetH,
    });
  }
}

function registerIpcHandlers(): void {
  ipcMain.on('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('orders:get-config', () => {
    const hasPath = activeFolderPath.length > 0;
    return {
      folderPath: activeFolderPath,
      folderName: hasPath ? path.basename(activeFolderPath) || activeFolderPath : 'Папку не обрано',
      exists: hasPath && fsSync.existsSync(activeFolderPath),
    };
  });

  ipcMain.handle('orders:pick-folder', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Обрати папку з нотатками замовлень',
      defaultPath:
        activeFolderPath && fsSync.existsSync(activeFolderPath)
          ? activeFolderPath
          : undefined,
      properties: ['openDirectory'],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);

    if (res.canceled || res.filePaths.length === 0) return null;

    const picked = res.filePaths[0];
    activeFolderPath = picked;
    saveFolderPath(picked);
    startWatcher(picked);
    if (automationConfig.autoCreateDailyTemplate) {
      await ensureTodayTemplateFile(picked);
    }
    broadcastOrdersChanged();

    return {
      folderPath: picked,
      folderName: path.basename(picked) || picked,
    };
  });

  ipcMain.handle('orders:read-all', async () => {
    return readAllOrderFiles(activeFolderPath);
  });

  ipcMain.handle('orders:open-path', async (_event, targetPath: string) => {
    const cleaned = typeof targetPath === 'string' ? targetPath.trim() : '';
    if (!cleaned) {
      return { ok: false, error: 'Шлях порожній.' };
    }
    try {
      if (!fsSync.existsSync(cleaned)) {
        return { ok: false, error: 'Папка або мережевий шлях недоступні.' };
      }
      const stat = await fs.stat(cleaned);
      if (stat.isDirectory()) {
        const errMsg = await shell.openPath(cleaned);
        if (errMsg) {
          return { ok: false, error: errMsg };
        }
      } else {
        shell.showItemInFolder(cleaned);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Не вдалося відкрити папку.',
      };
    }
  });

  ipcMain.handle('orders:open-in-obsidian', async (_event, fileName: string) => {
    const safeName = typeof fileName === 'string' ? path.basename(fileName.trim()) : '';
    if (!safeName || !ORDER_FILE_REGEX.test(safeName)) {
      return { ok: false, error: 'Некоректне ім’я файлу нотатки.' };
    }
    try {
      const fullPath = path.join(activeFolderPath, safeName);
      if (!fsSync.existsSync(fullPath)) {
        return { ok: false, error: 'Файл нотатки не знайдено.' };
      }
      const uri = `obsidian://open?path=${encodeURIComponent(fullPath)}`;
      await shell.openExternal(uri);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Не вдалося відкрити файл в Obsidian.',
      };
    }
  });

  ipcMain.handle('orders:mutate-entry', async (_event, mutation: OrderEntryMutation) => {
    const safeName =
      typeof mutation?.fileName === 'string' ? path.basename(mutation.fileName.trim()) : '';
    if (!safeName || !ORDER_FILE_REGEX.test(safeName)) {
      return { ok: false, error: 'Некоректне ім’я файлу нотатки.' };
    }
    if (!activeFolderPath || !fsSync.existsSync(activeFolderPath)) {
      return { ok: false, error: 'Папка з нотатками замовлень недоступна.' };
    }
    const fullPath = path.join(activeFolderPath, safeName);
    if (!fsSync.existsSync(fullPath)) {
      return { ok: false, error: 'Файл нотатки не знайдено.' };
    }
    try {
      const existing = await fs.readFile(fullPath, 'utf-8');
      const result = mutateOrderEntryInMarkdown(existing, mutation);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      await fs.writeFile(fullPath, result.content, 'utf-8');
      broadcastOrdersChanged();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Не вдалося оновити файл нотатки.',
      };
    }
  });

  ipcMain.handle('widget:get-state', () => {
    return getCurrentWidgetPublicState();
  });

  ipcMain.handle('widget:toggle', () => {
    const isVisible = Boolean(
      widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()
    );
    if (isVisible) {
      closeWidgetWindow();
    } else {
      createWidgetWindow();
    }
    return getCurrentWidgetPublicState();
  });

  ipcMain.handle('widget:set-locked', (_event, locked: boolean) => {
    widgetState.locked = Boolean(locked);
    saveWidgetState();
    broadcastWidgetState();
    return getCurrentWidgetPublicState();
  });

  ipcMain.on('widget:close', () => {
    closeWidgetWindow();
  });

  ipcMain.on('widget:open-main', () => {
    createMainWindow();
  });

  ipcMain.handle('timers:get-state', () => {
    return getCurrentTimersPublicState();
  });

  ipcMain.on('timers:open', (_event, prefillOrder: TimerOrderPrefill | null) => {
    createTimersWindow(prefillOrder);
  });

  ipcMain.on('timers:close', () => {
    if (timersWindow && !timersWindow.isDestroyed()) {
      timersWindow.close();
    }
  });

  ipcMain.handle('timers:set-always-on-top', (_event, alwaysOnTop: boolean) => {
    timersState.alwaysOnTop = Boolean(alwaysOnTop);
    saveTimersState();
    if (timersWindow && !timersWindow.isDestroyed()) {
      timersWindow.setAlwaysOnTop(timersState.alwaysOnTop, 'floating');
    }
    broadcastTimersState();
    return getCurrentTimersPublicState();
  });

  ipcMain.on('timers:set-compact', (_event, compact: boolean, height?: number) => {
    isTimersCompact = Boolean(compact);
    applyFloatingToolCompactMode(timersWindow, timersState, isTimersCompact, height);
  });

  ipcMain.handle('timers:get-pending-order', () => {
    const order = pendingTimerOrder;
    pendingTimerOrder = null;
    return order;
  });

  ipcMain.on('timers:notify-sync', (event) => {
    for (const win of [mainWindow, timersWindow]) {
      if (win && !win.isDestroyed() && win.webContents !== event.sender) {
        win.webContents.send('timers:sync');
      }
    }
  });

  ipcMain.handle('stopwatches:get-state', () => {
    return getCurrentStopwatchesPublicState();
  });

  ipcMain.on('stopwatches:open', (_event, prefillOrder: TimerOrderPrefill | null) => {
    createStopwatchesWindow(prefillOrder);
  });

  ipcMain.on('stopwatches:close', () => {
    if (stopwatchesWindow && !stopwatchesWindow.isDestroyed()) {
      stopwatchesWindow.close();
    }
  });

  ipcMain.handle('stopwatches:set-always-on-top', (_event, alwaysOnTop: boolean) => {
    stopwatchesState.alwaysOnTop = Boolean(alwaysOnTop);
    saveStopwatchesState();
    if (stopwatchesWindow && !stopwatchesWindow.isDestroyed()) {
      stopwatchesWindow.setAlwaysOnTop(stopwatchesState.alwaysOnTop, 'floating');
    }
    broadcastStopwatchesState();
    return getCurrentStopwatchesPublicState();
  });

  ipcMain.on('stopwatches:set-compact', (_event, compact: boolean, height?: number) => {
    isStopwatchesCompact = Boolean(compact);
    applyFloatingToolCompactMode(
      stopwatchesWindow,
      stopwatchesState,
      isStopwatchesCompact,
      height
    );
  });

  ipcMain.handle('stopwatches:get-pending-order', () => {
    const order = pendingStopwatchOrder;
    pendingStopwatchOrder = null;
    return order;
  });

  ipcMain.on('stopwatches:notify-sync', (event) => {
    for (const win of [mainWindow, stopwatchesWindow]) {
      if (win && !win.isDestroyed() && win.webContents !== event.sender) {
        win.webContents.send('stopwatches:sync');
      }
    }
  });

  ipcMain.handle('updater:get-state', () => {
    return updaterState;
  });

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      return setUpdaterState({ status: 'unsupported' });
    }
    try {
      setUpdaterState({ status: 'checking', error: undefined });
      await autoUpdater.checkForUpdates();
    } catch (err) {
      setUpdaterState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Не вдалося перевірити оновлення.',
      });
    }
    return updaterState;
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) {
      return setUpdaterState({ status: 'unsupported' });
    }
    try {
      setUpdaterState({ status: 'downloading', progress: 0, error: undefined });
      await autoUpdater.downloadUpdate();
    } catch (err) {
      setUpdaterState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Не вдалося завантажити оновлення.',
      });
    }
    return updaterState;
  });

  ipcMain.on('updater:install', () => {
    if (!app.isPackaged) return;
    isQuitting = true;
    stopWatcher();
    autoUpdater.quitAndInstall(false, true);
  });

  ipcMain.handle('automation:update-config', async (_event, cfg: AutomationConfig) => {
    automationConfig = {
      ...automationConfig,
      quickCaptureEnabled: Boolean(cfg.quickCaptureEnabled),
      autoCreateDailyTemplate: Boolean(cfg.autoCreateDailyTemplate),
      dailyTemplatePath:
        typeof cfg.dailyTemplatePath === 'string'
          ? cfg.dailyTemplatePath.trim()
          : automationConfig.dailyTemplatePath,
    };
    saveOrdersConfigFile(automationConfig);
    syncGlobalHotkeys();
    if (automationConfig.autoCreateDailyTemplate) {
      await ensureTodayTemplateFile(activeFolderPath);
    }
  });

  ipcMain.handle('automation:pick-template', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Обрати .md шаблон щоденної нотатки',
      defaultPath:
        automationConfig.dailyTemplatePath && fsSync.existsSync(automationConfig.dailyTemplatePath)
          ? path.dirname(automationConfig.dailyTemplatePath)
          : activeFolderPath && fsSync.existsSync(activeFolderPath)
            ? activeFolderPath
            : undefined,
      properties: ['openFile'],
      filters: [
        { name: 'Markdown шаблон', extensions: ['md'] },
        { name: 'Усі файли', extensions: ['*'] },
      ],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;

    const filePath = res.filePaths[0];
    automationConfig.dailyTemplatePath = filePath;
    saveOrdersConfigFile({ dailyTemplatePath: filePath });
    return {
      filePath,
      fileName: path.basename(filePath) || filePath,
    };
  });

  ipcMain.handle('automation:clear-template', () => {
    automationConfig.dailyTemplatePath = '';
    saveOrdersConfigFile({ dailyTemplatePath: '' });
  });

  ipcMain.handle('automation:set-context-menu', async (_event, enabled: boolean) => {
    return applyExplorerContextMenu(Boolean(enabled));
  });

  ipcMain.handle('automation:get-pending-capture', () => {
    return pendingCapturePayload;
  });

  ipcMain.on('automation:close-capture-window', () => {
    pendingCapturePayload = null;
    if (captureWindow && !captureWindow.isDestroyed()) {
      captureWindow.close();
    }
  });

  ipcMain.on('automation:resize-capture-window', (_event, requestedHeight: number) => {
    resizeFloatingWindowHeight(captureWindow, requestedHeight, CAPTURE_MIN_HEIGHT);
  });

  ipcMain.handle('automation:get-selected-explorer-folder', async () => {
    return getSelectedExplorerFolderPath();
  });

  ipcMain.handle('automation:get-pending-create-folders', () => {
    return pendingCreateFoldersPayload;
  });

  ipcMain.on('automation:close-create-folders-window', () => {
    pendingCreateFoldersPayload = null;
    if (createFoldersWindow && !createFoldersWindow.isDestroyed()) {
      createFoldersWindow.close();
    }
  });

  ipcMain.on('automation:resize-create-folders-window', (_event, requestedHeight: number) => {
    resizeFloatingWindowHeight(createFoldersWindow, requestedHeight, FOLDERS_MIN_HEIGHT);
  });

  ipcMain.handle('automation:pick-folder-for-work-structure', async () => {
    const opts: Electron.OpenDialogOptions = {
      title: 'Оберіть папку для створення робочої структури',
      properties: ['openDirectory'],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;
    const basePath = res.filePaths[0];
    return {
      basePath,
      folderName: path.basename(basePath.replace(/[\\/]+$/, '')) || basePath,
    };
  });

  ipcMain.handle(
    'automation:create-work-folders',
    async (
      _event,
      basePath: string,
      dateSubfolder: string | null,
      subfolders: string[],
      openAfterCreate = false
    ) => {
      const cleanBase = typeof basePath === 'string' ? basePath.trim() : '';
      if (!cleanBase || !fsSync.existsSync(cleanBase)) {
        return { ok: false, error: 'Базова папка недоступна.' };
      }

      const cleanSubfolderPaths: string[][] = Array.isArray(subfolders)
        ? subfolders
            .map((entry) => {
              if (typeof entry !== 'string') return [];
              return entry
                .split(/[\\/]+/)
                .map((seg) => seg.trim().replace(/[<>:"|?*]/g, ''))
                .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
            })
            .filter((segments) => segments.length > 0)
        : [];
      const cleanDate =
        typeof dateSubfolder === 'string'
          ? dateSubfolder.trim().replace(/[<>:"/\\|?*]/g, '')
          : '';
      if (cleanSubfolderPaths.length === 0 && !cleanDate) {
        return { ok: false, error: 'Оберіть хоча б одну підпапку або вкажіть папку дати.' };
      }

      const targetRoot = cleanDate ? path.join(cleanBase, cleanDate) : cleanBase;

      try {
        if (cleanSubfolderPaths.length === 0) {
          await fs.mkdir(targetRoot, { recursive: true });
        } else {
          for (const segments of cleanSubfolderPaths) {
            await fs.mkdir(path.join(targetRoot, ...segments), { recursive: true });
          }
        }
        if (openAfterCreate) {
          void shell.openPath(targetRoot);
        }
        return { ok: true, createdPath: targetRoot };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : 'Не вдалося створити робочі папки.',
        };
      }
    }
  );

  ipcMain.handle('automation:ensure-today-template', async () => {
    return ensureTodayTemplateFile(activeFolderPath);
  });

  ipcMain.handle(
    'automation:append-entry',
    async (_event, target: CaptureTarget, blockText: string) => {
      const cleaned = typeof blockText === 'string' ? blockText.trim() : '';
      if (!cleaned) {
        return { ok: false, error: 'Порожній блок для вставки.' };
      }

      const ensured = await ensureTodayTemplateFile(activeFolderPath);
      if (!ensured.ok || !ensured.fileName) {
        return { ok: false, error: ensured.error || 'Папка Obsidian недоступна.' };
      }

      const fullPath = path.join(activeFolderPath, ensured.fileName);
      try {
        const existing = await fs.readFile(fullPath, 'utf-8');
        const updated = insertBlockIntoDailyMarkdown(existing, target, cleaned);
        await fs.writeFile(fullPath, updated, 'utf-8');
        broadcastOrdersChanged();
        return {
          ok: true,
          fileName: ensured.fileName,
          createdFile: Boolean(ensured.created),
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Не вдалося записати дані у файл Obsidian.',
        };
      }
    }
  );
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const cliAction = parseCliActionFromArgv(commandLine);
    if (cliAction?.kind === 'capture') {
      void openQuickCaptureForFolder(cliAction.target, cliAction.folderPath);
      return;
    }
    if (cliAction?.kind === 'create-folders') {
      openCreateFoldersForPath(cliAction.folderPath);
      return;
    }
    if (cliAction?.kind === 'timers') {
      createTimersWindow();
      return;
    }
    if (cliAction?.kind === 'stopwatches') {
      createStopwatchesWindow();
      return;
    }
    createMainWindow();
  });

  app.whenReady().then(() => {
    const savedCfg = loadOrdersConfigFile();
    activeFolderPath =
      typeof savedCfg.folderPath === 'string' && savedCfg.folderPath.trim().length > 0
        ? savedCfg.folderPath.trim()
        : '';
    automationConfig = {
      quickCaptureEnabled:
        typeof savedCfg.quickCaptureEnabled === 'boolean'
          ? savedCfg.quickCaptureEnabled
          : true,
      autoCreateDailyTemplate:
        typeof savedCfg.autoCreateDailyTemplate === 'boolean'
          ? savedCfg.autoCreateDailyTemplate
          : true,
      dailyTemplatePath:
        typeof savedCfg.dailyTemplatePath === 'string'
          ? savedCfg.dailyTemplatePath.trim()
          : '',
      contextMenuEnabled:
        typeof savedCfg.contextMenuEnabled === 'boolean'
          ? savedCfg.contextMenuEnabled
          : false,
    };
    widgetState = loadWidgetState();
    timersState = loadTimersState();
    stopwatchesState = loadStopwatchesState();

    registerIpcHandlers();
    setupAutoUpdater();
    createTray();
    if (process.platform === 'win32' && app.isPackaged) {
      app.setUserTasks([
        {
          program: process.execPath,
          arguments: '--stopwatches',
          iconPath: process.execPath,
          iconIndex: 0,
          title: 'Секундоміри',
          description: 'Відкрити окреме вікно секундомірів OrderPulse',
        },
        {
          program: process.execPath,
          arguments: '--timers',
          iconPath: process.execPath,
          iconIndex: 0,
          title: 'Таймери',
          description: 'Відкрити окреме вікно таймерів OrderPulse',
        },
      ]);
    }
    startWatcher(activeFolderPath);
    syncGlobalHotkeys();

    if (automationConfig.contextMenuEnabled && app.isPackaged) {
      void applyExplorerContextMenu(true);
    }

    if (automationConfig.autoCreateDailyTemplate) {
      void ensureTodayTemplateFile(activeFolderPath);
    }
    dailyTemplateTimer = setInterval(() => {
      if (automationConfig.autoCreateDailyTemplate) {
        void ensureTodayTemplateFile(activeFolderPath);
      }
    }, 15 * 60 * 1000);

    const startupAction = parseCliActionFromArgv(process.argv);
    if (startupAction?.kind === 'capture') {
      void openQuickCaptureForFolder(startupAction.target, startupAction.folderPath);
    } else if (startupAction?.kind === 'create-folders') {
      openCreateFoldersForPath(startupAction.folderPath);
    } else if (startupAction?.kind === 'timers') {
      createTimersWindow();
    } else if (startupAction?.kind === 'stopwatches') {
      createStopwatchesWindow();
    } else {
      createMainWindow();
    }
    if (widgetState.enabled) {
      createWidgetWindow();
    }

    if (app.isPackaged) {
      setTimeout(() => {
        void autoUpdater.checkForUpdates().catch(() => {});
      }, 4500);
    }

    app.on('activate', () => {
      createMainWindow();
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (dailyTemplateTimer) {
      clearInterval(dailyTemplateTimer);
      dailyTemplateTimer = null;
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopWatcher();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

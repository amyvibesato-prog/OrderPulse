import { contextBridge, ipcRenderer } from 'electron';
import type {
  AutomationConfig,
  CaptureTarget,
  CreateFoldersPayload,
  OrderEntryMutation,
  OrderPulseDesktopApi,
  QuickCapturePayload,
  UpdaterState,
  WidgetPublicState,
} from '../src/types/desktopBridge';

const electronAPI: OrderPulseDesktopApi = {
  isDesktopApp: true,

  minimize: () => {
    ipcRenderer.send('window:minimize');
  },
  maximize: () => {
    ipcRenderer.send('window:toggle-maximize');
  },
  close: () => {
    ipcRenderer.send('window:close');
  },

  getOrdersConfig: () => ipcRenderer.invoke('orders:get-config'),
  pickOrdersFolder: () => ipcRenderer.invoke('orders:pick-folder'),
  readAllOrderFiles: () => ipcRenderer.invoke('orders:read-all'),
  onOrdersChanged: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('orders:changed', listener);
    return () => {
      ipcRenderer.removeListener('orders:changed', listener);
    };
  },
  openNetworkPath: (targetPath: string) => ipcRenderer.invoke('orders:open-path', targetPath),
  openInObsidian: (fileName: string) => ipcRenderer.invoke('orders:open-in-obsidian', fileName),
  mutateOrderEntry: (mutation: OrderEntryMutation) =>
    ipcRenderer.invoke('orders:mutate-entry', mutation),

  getWidgetState: () => ipcRenderer.invoke('widget:get-state'),
  toggleWidget: () => ipcRenderer.invoke('widget:toggle'),
  setWidgetLocked: (locked: boolean) => ipcRenderer.invoke('widget:set-locked', locked),
  closeWidget: () => {
    ipcRenderer.send('widget:close');
  },
  openMainWindow: () => {
    ipcRenderer.send('widget:open-main');
  },
  onWidgetStateChanged: (callback: (state: WidgetPublicState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: WidgetPublicState) => {
      callback(state);
    };
    ipcRenderer.on('widget:state-changed', listener);
    return () => {
      ipcRenderer.removeListener('widget:state-changed', listener);
    };
  },

  getUpdaterState: () => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => {
    ipcRenderer.send('updater:install');
  },
  onUpdaterStateChanged: (callback: (state: UpdaterState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: UpdaterState) => {
      callback(state);
    };
    ipcRenderer.on('updater:state', listener);
    return () => {
      ipcRenderer.removeListener('updater:state', listener);
    };
  },

  updateAutomationConfig: (config: AutomationConfig) =>
    ipcRenderer.invoke('automation:update-config', config),
  pickDailyTemplate: () => ipcRenderer.invoke('automation:pick-template'),
  clearDailyTemplate: () => ipcRenderer.invoke('automation:clear-template'),
  setContextMenuEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('automation:set-context-menu', enabled),
  ensureTodayTemplate: () => ipcRenderer.invoke('automation:ensure-today-template'),
  appendCapturedEntry: (target: CaptureTarget, blockText: string) =>
    ipcRenderer.invoke('automation:append-entry', target, blockText),
  getPendingCapture: () => ipcRenderer.invoke('automation:get-pending-capture'),
  closeCaptureWindow: () => {
    ipcRenderer.send('automation:close-capture-window');
  },
  resizeCaptureWindow: (height: number) => {
    ipcRenderer.send('automation:resize-capture-window', height);
  },
  onQuickCaptureTriggered: (callback: (payload: QuickCapturePayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: QuickCapturePayload) => {
      callback(payload);
    };
    ipcRenderer.on('automation:quick-capture', listener);
    return () => {
      ipcRenderer.removeListener('automation:quick-capture', listener);
    };
  },

  getPendingCreateFolders: () => ipcRenderer.invoke('automation:get-pending-create-folders'),
  closeCreateFoldersWindow: () => {
    ipcRenderer.send('automation:close-create-folders-window');
  },
  resizeCreateFoldersWindow: (height: number) => {
    ipcRenderer.send('automation:resize-create-folders-window', height);
  },
  createWorkFolders: (
    basePath: string,
    dateSubfolder: string | null,
    subfolders: string[],
    openAfterCreate?: boolean
  ) =>
    ipcRenderer.invoke(
      'automation:create-work-folders',
      basePath,
      dateSubfolder,
      subfolders,
      Boolean(openAfterCreate)
    ),
  pickFolderForWorkStructure: () => ipcRenderer.invoke('automation:pick-folder-for-work-structure'),
  onCreateFoldersTriggered: (callback: (payload: CreateFoldersPayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: CreateFoldersPayload) => {
      callback(payload);
    };
    ipcRenderer.on('automation:create-folders', listener);
    return () => {
      ipcRenderer.removeListener('automation:create-folders', listener);
    };
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

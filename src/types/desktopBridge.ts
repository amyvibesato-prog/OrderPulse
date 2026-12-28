export interface OrderPulseConfigInfo {
  folderPath: string;
  folderName: string;
  exists: boolean;
}

export interface RawOrderFile {
  fileName: string;
  content: string;
}

export interface WidgetPublicState {
  visible: boolean;
  locked: boolean;
}

export interface TimersWindowPublicState {
  visible: boolean;
  alwaysOnTop: boolean;
}

export interface StopwatchesWindowPublicState {
  visible: boolean;
  alwaysOnTop: boolean;
}

export interface TimerOrderPrefill {
  orderId: string;
  orderCode: string;
  client: string;
  date: string;
  rawTitle: string;
}

export interface OpenPathResult {
  ok: boolean;
  error?: string;
}

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported';

export interface UpdaterState {
  status: UpdaterStatus;
  currentVersion: string;
  availableVersion?: string;
  progress?: number;
  error?: string;
}

export type CaptureTarget = 'orders' | 'defects';

export interface QuickCapturePayload {
  target: CaptureTarget;
  folderPath: string;
  folderName: string;
  modTime: string;
}

export interface AutomationConfig {
  quickCaptureEnabled: boolean;
  autoCreateDailyTemplate: boolean;
  dailyTemplatePath?: string;
  contextMenuEnabled?: boolean;
}

export interface PickTemplateResult {
  filePath: string;
  fileName: string;
}

export interface ContextMenuToggleResult {
  ok: boolean;
  enabled: boolean;
  error?: string;
}

export interface CreateFoldersPayload {
  basePath: string;
  folderName: string;
}

export interface CreateFoldersResult {
  ok: boolean;
  createdPath?: string;
  error?: string;
}

export type OrderEntryMutation =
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

export interface MutateEntryResult {
  ok: boolean;
  error?: string;
}

export interface AppendEntryResult {
  ok: boolean;
  fileName?: string;
  createdFile?: boolean;
  error?: string;
}

export interface EnsureTodayTemplateResult {
  ok: boolean;
  fileName?: string;
  created?: boolean;
  error?: string;
}

export interface OrderPulseDesktopApi {
  isDesktopApp: boolean;

  minimize: () => void;
  maximize: () => void;
  close: () => void;

  getOrdersConfig: () => Promise<OrderPulseConfigInfo>;
  pickOrdersFolder: () => Promise<{ folderPath: string; folderName: string } | null>;
  readAllOrderFiles: () => Promise<RawOrderFile[]>;
  onOrdersChanged: (callback: () => void) => () => void;
  openNetworkPath: (targetPath: string) => Promise<OpenPathResult>;
  openInObsidian: (fileName: string) => Promise<OpenPathResult>;
  mutateOrderEntry: (mutation: OrderEntryMutation) => Promise<MutateEntryResult>;

  getWidgetState: () => Promise<WidgetPublicState>;
  toggleWidget: () => Promise<WidgetPublicState>;
  setWidgetLocked: (locked: boolean) => Promise<WidgetPublicState>;
  closeWidget: () => void;
  openMainWindow: () => void;
  onWidgetStateChanged: (callback: (state: WidgetPublicState) => void) => () => void;

  getUpdaterState: () => Promise<UpdaterState>;
  checkForUpdates: () => Promise<UpdaterState>;
  downloadUpdate: () => Promise<UpdaterState>;
  installUpdate: () => void;
  onUpdaterStateChanged: (callback: (state: UpdaterState) => void) => () => void;

  updateAutomationConfig: (config: AutomationConfig) => Promise<void>;
  pickDailyTemplate: () => Promise<PickTemplateResult | null>;
  clearDailyTemplate: () => Promise<void>;
  setContextMenuEnabled: (enabled: boolean) => Promise<ContextMenuToggleResult>;
  ensureTodayTemplate: () => Promise<EnsureTodayTemplateResult>;
  appendCapturedEntry: (
    target: CaptureTarget,
    blockText: string
  ) => Promise<AppendEntryResult>;
  getPendingCapture: () => Promise<QuickCapturePayload | null>;
  closeCaptureWindow: () => void;
  resizeCaptureWindow: (height: number) => void;
  getSelectedExplorerFolder: () => Promise<string | null>;
  onQuickCaptureTriggered: (
    callback: (payload: QuickCapturePayload) => void
  ) => () => void;

  getPendingCreateFolders: () => Promise<CreateFoldersPayload | null>;
  closeCreateFoldersWindow: () => void;
  resizeCreateFoldersWindow: (height: number) => void;
  createWorkFolders: (
    basePath: string,
    dateSubfolder: string | null,
    subfolders: string[],
    openAfterCreate?: boolean
  ) => Promise<CreateFoldersResult>;
  pickFolderForWorkStructure: () => Promise<CreateFoldersPayload | null>;
  onCreateFoldersTriggered: (
    callback: (payload: CreateFoldersPayload) => void
  ) => () => void;

  getTimersState: () => Promise<TimersWindowPublicState>;
  openTimersWindow: (prefillOrder?: TimerOrderPrefill | null) => void;
  closeTimersWindow: () => void;
  setTimersAlwaysOnTop: (alwaysOnTop: boolean) => Promise<TimersWindowPublicState>;
  setTimersCompactMode: (compact: boolean, height?: number) => void;
  getPendingTimerOrder: () => Promise<TimerOrderPrefill | null>;
  notifyTimersSync: () => void;
  onTimersStateChanged: (
    callback: (state: TimersWindowPublicState) => void
  ) => () => void;
  onTimersPrefillOrder: (
    callback: (order: TimerOrderPrefill) => void
  ) => () => void;
  onTimersSync: (callback: () => void) => () => void;

  getStopwatchesState: () => Promise<StopwatchesWindowPublicState>;
  openStopwatchesWindow: (prefillOrder?: TimerOrderPrefill | null) => void;
  closeStopwatchesWindow: () => void;
  setStopwatchesAlwaysOnTop: (
    alwaysOnTop: boolean
  ) => Promise<StopwatchesWindowPublicState>;
  setStopwatchesCompactMode: (compact: boolean, height?: number) => void;
  getPendingStopwatchOrder: () => Promise<TimerOrderPrefill | null>;
  notifyStopwatchesSync: () => void;
  onStopwatchesStateChanged: (
    callback: (state: StopwatchesWindowPublicState) => void
  ) => () => void;
  onStopwatchesPrefillOrder: (
    callback: (order: TimerOrderPrefill) => void
  ) => () => void;
  onStopwatchesSync: (callback: () => void) => () => void;
}

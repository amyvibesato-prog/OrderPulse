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
  ensureTodayTemplate: () => Promise<EnsureTodayTemplateResult>;
  appendCapturedEntry: (
    target: CaptureTarget,
    blockText: string
  ) => Promise<AppendEntryResult>;
  onQuickCaptureTriggered: (
    callback: (payload: QuickCapturePayload) => void
  ) => () => void;
}

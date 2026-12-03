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
}

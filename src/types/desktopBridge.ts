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
}

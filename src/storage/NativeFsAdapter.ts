import type { OrderPulseDesktopApi } from '../types/desktopBridge';
import type { DayRecord } from '../types/orders';
import { parseOrderDayMarkdown } from '../utils/ordersParser';
import type { OrdersSourceAdapter } from './OrdersSourceAdapter';

interface DesktopWindow extends Window {
  electronAPI?: OrderPulseDesktopApi;
}

export function getDesktopApi(): OrderPulseDesktopApi | undefined {
  if (typeof window === 'undefined') return undefined;
  const api = (window as DesktopWindow).electronAPI;
  return api?.isDesktopApp ? api : undefined;
}

export class NativeFsAdapter implements OrdersSourceAdapter {
  private sourceLabel = 'Замовлення';

  getSourceLabel(): string {
    return this.sourceLabel;
  }

  async pickFolder(): Promise<boolean> {
    const api = getDesktopApi();
    if (!api) return false;
    const res = await api.pickOrdersFolder();
    if (!res) return false;
    this.sourceLabel = `Obsidian / ${res.folderName}`;
    return true;
  }

  async loadAllDays(): Promise<DayRecord[]> {
    const api = getDesktopApi();
    if (!api) return [];

    const cfg = await api.getOrdersConfig();
    this.sourceLabel = cfg.exists
      ? `Obsidian / ${cfg.folderName}`
      : `${cfg.folderName} (папку не знайдено)`;

    const rawFiles = await api.readAllOrderFiles();
    return rawFiles
      .map((f) => parseOrderDayMarkdown(f.fileName, f.content))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
}

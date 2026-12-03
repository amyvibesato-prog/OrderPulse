import type { OrderPulseDesktopApi, RawOrderFile } from '../types/desktopBridge';
import type { DayRecord, ParserSectionRules } from '../types/orders';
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
  private sourceLabel = 'Папку не обрано';

  getSourceLabel(): string {
    return this.sourceLabel;
  }

  async pickFolder(): Promise<boolean> {
    const api = getDesktopApi();
    if (!api) return false;
    const res = await api.pickOrdersFolder();
    if (!res) return false;
    this.sourceLabel = res.folderName || 'Замовлення';
    return true;
  }

  async loadAllRawFiles(): Promise<RawOrderFile[]> {
    const api = getDesktopApi();
    if (!api) return [];

    const cfg = await api.getOrdersConfig();
    if (!cfg.folderPath) {
      this.sourceLabel = 'Папку не обрано';
      return [];
    }
    this.sourceLabel = cfg.exists
      ? cfg.folderName
      : `${cfg.folderName} (папку не знайдено)`;

    return api.readAllOrderFiles();
  }

  async loadAllDays(sectionRules?: ParserSectionRules): Promise<DayRecord[]> {
    const rawFiles = await this.loadAllRawFiles();
    return rawFiles
      .map((f) => parseOrderDayMarkdown(f.fileName, f.content, sectionRules))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
}

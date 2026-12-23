import type { OrderStopwatch, OrderTimerAttachment } from '../types/orders';

export const STOPWATCHES_STORAGE_KEY = 'orderpulse:stopwatches:v1';

export function loadStopwatches(): OrderStopwatch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STOPWATCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid: OrderStopwatch[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<OrderStopwatch>;
      if (typeof obj.id !== 'string') continue;

      const status =
        obj.status === 'running' || obj.status === 'paused' || obj.status === 'completed'
          ? obj.status
          : 'paused';
      const elapsedMs =
        typeof obj.elapsedMs === 'number' && Number.isFinite(obj.elapsedMs)
          ? Math.max(0, obj.elapsedMs)
          : 0;
      const startedAt =
        status === 'running' &&
        typeof obj.startedAt === 'number' &&
        Number.isFinite(obj.startedAt)
          ? obj.startedAt
          : null;

      const order: OrderTimerAttachment | undefined =
        obj.order &&
        typeof obj.order === 'object' &&
        typeof obj.order.orderId === 'string' &&
        typeof obj.order.orderCode === 'string'
          ? {
              orderId: obj.order.orderId,
              orderCode: obj.order.orderCode,
              client: typeof obj.order.client === 'string' ? obj.order.client : '',
              date: typeof obj.order.date === 'string' ? obj.order.date : '',
              rawTitle: typeof obj.order.rawTitle === 'string' ? obj.order.rawTitle : '',
            }
          : undefined;

      valid.push({
        id: obj.id,
        label: typeof obj.label === 'string' ? obj.label : '',
        elapsedMs,
        startedAt,
        status: status === 'running' && startedAt === null ? 'paused' : status,
        createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
        completedAt: typeof obj.completedAt === 'number' ? obj.completedAt : null,
        order,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveStopwatches(stopwatches: OrderStopwatch[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STOPWATCHES_STORAGE_KEY, JSON.stringify(stopwatches));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStopwatchElapsedMs(sw: OrderStopwatch, now = Date.now()): number {
  if (sw.status === 'running' && sw.startedAt !== null) {
    return Math.max(0, sw.elapsedMs + Math.max(0, now - sw.startedAt));
  }
  return Math.max(0, sw.elapsedMs);
}

export function formatStopwatchDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

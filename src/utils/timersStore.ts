import type { OrderTimer, OrderTimerAttachment } from '../types/orders';

export const TIMERS_STORAGE_KEY = 'orderpulse:timers:v1';
export const TIMERS_MUTED_STORAGE_KEY = 'orderpulse:timers-muted:v1';

export function loadTimers(): OrderTimer[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TIMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid: OrderTimer[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<OrderTimer>;
      if (typeof obj.id !== 'string' || typeof obj.durationMs !== 'number') continue;

      let status = obj.status ?? 'paused';
      let remainingMs = typeof obj.remainingMs === 'number' ? obj.remainingMs : obj.durationMs;
      let endTime = typeof obj.endTime === 'number' ? obj.endTime : null;

      if (status === 'running' && endTime !== null) {
        const left = endTime - now;
        if (left <= 0) {
          status = 'completed';
          remainingMs = 0;
          endTime = null;
        } else {
          remainingMs = left;
        }
      }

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
        durationMs: Math.max(1000, obj.durationMs),
        remainingMs: Math.max(0, remainingMs),
        endTime,
        status:
          status === 'running' || status === 'paused' || status === 'completed'
            ? status
            : 'paused',
        createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
        order,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveTimers(timers: OrderTimer[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(timers));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTimersMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TIMERS_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTimersMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TIMERS_MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function getTimerRemainingMs(timer: OrderTimer, now = Date.now()): number {
  if (timer.status === 'completed') return 0;
  if (timer.status === 'running' && timer.endTime !== null) {
    return Math.max(0, timer.endTime - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function formatTimerDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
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

export function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.16, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(587.33, 0, 0.22); // D5
    playTone(880, 0.18, 0.35); // A5
    playTone(1046.5, 0.42, 0.45); // C6

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore audio context restrictions
  }
}

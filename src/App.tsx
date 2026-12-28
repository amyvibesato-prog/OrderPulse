import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { CreateFoldersModal } from './components/CreateFoldersModal';
import { DesktopWidgetView } from './components/DesktopWidgetView';
import { HeaderBar } from './components/HeaderBar';
import { KpiRow } from './components/KpiRow';
import { OrdersListPanel } from './components/OrdersListPanel';
import { ProductivityChart } from './components/ProductivityChart';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { SettingsView } from './components/SettingsView';
import { StopwatchesView } from './components/StopwatchesView';
import { TimersView } from './components/TimersView';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import {
  FileSystemSourceAdapter,
  type OrdersSourceAdapter,
} from './storage/OrdersSourceAdapter';
import { getDesktopApi, NativeFsAdapter } from './storage/NativeFsAdapter';
import type {
  CaptureTarget,
  CreateFoldersPayload,
  OrderEntryMutation,
  QuickCapturePayload,
  RawOrderFile,
  StopwatchesWindowPublicState,
  TimerOrderPrefill,
  TimersWindowPublicState,
  UpdaterState,
} from './types/desktopBridge';
import type {
  AppSettings,
  CountMode,
  ListScope,
  OrderEntry,
  OrderStopwatch,
  OrderTimer,
  PeriodWindow,
  ToastMessage,
  WarningOverridesMap,
} from './types/orders';
import {
  buildAnalytics,
  formatTimeDisplay,
  getReferenceEndDate,
  shiftYearMonth,
} from './utils/analytics';
import { formatOrderCode, parseOrderDayMarkdown } from './utils/ordersParser';
import {
  loadAppSettings,
  saveAppSettings,
  SETTINGS_STORAGE_KEY,
} from './utils/settingsStore';
import {
  loadStopwatches,
  saveStopwatches,
  STOPWATCHES_STORAGE_KEY,
} from './utils/stopwatchesStore';
import {
  loadTimers,
  loadTimersMuted,
  playTimerChime,
  saveTimers,
  TIMERS_STORAGE_KEY,
} from './utils/timersStore';
import {
  applyWarningOverrides,
  loadWarningOverrides,
  saveWarningOverrides,
  WARNING_OVERRIDES_STORAGE_KEY,
} from './utils/warningOverrides';

function formatTimeHm(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function detectWidgetMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('widget') === '1' || window.location.hash === '#widget';
}

function detectCaptureMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('capture') === '1' || window.location.hash === '#capture';
}

function detectCreateFoldersMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('folders') === '1' || window.location.hash === '#folders';
}

function detectTimersMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('timers') === '1' || window.location.hash === '#timers';
}

function detectStopwatchesMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('stopwatches') === '1' || window.location.hash === '#stopwatches';
}

export default function App() {
  const [isWidgetMode, setIsWidgetMode] = useState<boolean>(() =>
    detectWidgetMode()
  );
  const [isCaptureMode] = useState<boolean>(() => detectCaptureMode());
  const [isCreateFoldersMode] = useState<boolean>(() => detectCreateFoldersMode());
  const [isTimersMode] = useState<boolean>(() => detectTimersMode());
  const [isStopwatchesMode] = useState<boolean>(() => detectStopwatchesMode());
  const fsAdapterRef = useRef<FileSystemSourceAdapter>(new FileSystemSourceAdapter());
  const nativeAdapterRef = useRef<NativeFsAdapter>(new NativeFsAdapter());
  const desktopApi = getDesktopApi();

  const [activeAdapter, setActiveAdapter] = useState<OrdersSourceAdapter>(() =>
    desktopApi ? nativeAdapterRef.current : fsAdapterRef.current
  );
  const [rawFiles, setRawFiles] = useState<RawOrderFile[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>(() =>
    desktopApi ? nativeAdapterRef.current.getSourceLabel() : fsAdapterRef.current.getSourceLabel()
  );
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('—');
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(desktopApi));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodWindow>('month');
  const [countMode, setCountMode] = useState<CountMode>('positions');
  const [listScope, setListScope] = useState<ListScope>('period');
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [focusedDayDate, setFocusedDayDate] = useState<string | null>(null);
  const [focusedMonth, setFocusedMonth] = useState<string | null>(null);
  const [showDefectsOnly, setShowDefectsOnly] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [warningOverrides, setWarningOverrides] = useState<WarningOverridesMap>(() =>
    loadWarningOverrides()
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [updaterState, setUpdaterState] = useState<UpdaterState | null>(null);
  const [capturePayload, setCapturePayload] = useState<QuickCapturePayload | null>(null);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [createFoldersPayload, setCreateFoldersPayload] =
    useState<CreateFoldersPayload | null>(null);
  const [isCreatingFolders, setIsCreatingFolders] = useState<boolean>(false);
  const [timers, setTimers] = useState<OrderTimer[]>(() => loadTimers());
  const [timersNow, setTimersNow] = useState<number>(() => Date.now());
  const [timersWindowState, setTimersWindowState] = useState<TimersWindowPublicState>({
    visible: false,
    alwaysOnTop: false,
  });
  const [isTimersModalOpen, setIsTimersModalOpen] = useState<boolean>(false);
  const [prefillTimerOrder, setPrefillTimerOrder] = useState<TimerOrderPrefill | null>(
    null
  );
  const [stopwatches, setStopwatches] = useState<OrderStopwatch[]>(() =>
    loadStopwatches()
  );
  const [stopwatchesNow, setStopwatchesNow] = useState<number>(() => Date.now());
  const [stopwatchesWindowState, setStopwatchesWindowState] =
    useState<StopwatchesWindowPublicState>({
      visible: false,
      alwaysOnTop: false,
    });
  const [isStopwatchesModalOpen, setIsStopwatchesModalOpen] = useState<boolean>(false);
  const [prefillStopwatchOrder, setPrefillStopwatchOrder] =
    useState<TimerOrderPrefill | null>(null);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    void desktopApi.updateAutomationConfig({
      quickCaptureEnabled: settings.quickCaptureEnabled,
      autoCreateDailyTemplate: settings.autoCreateDailyTemplate,
      dailyTemplatePath: settings.dailyTemplatePath,
    });
  }, [
    desktopApi,
    settings.quickCaptureEnabled,
    settings.autoCreateDailyTemplate,
    settings.dailyTemplatePath,
  ]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    if (isCaptureMode) {
      void desktopApi.getPendingCapture().then((pending) => {
        if (pending) setCapturePayload(pending);
      });
    }
    return desktopApi.onQuickCaptureTriggered((payload) => {
      setCapturePayload(payload);
    });
  }, [desktopApi, isCaptureMode]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    if (isCreateFoldersMode) {
      void desktopApi.getPendingCreateFolders().then((pending) => {
        if (pending) setCreateFoldersPayload(pending);
      });
    }
    return desktopApi.onCreateFoldersTriggered((payload) => {
      setCreateFoldersPayload(payload);
    });
  }, [desktopApi, isCreateFoldersMode]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getTimersState().then((state) => {
      if (mounted && state) setTimersWindowState(state);
    });
    const unsubState = desktopApi.onTimersStateChanged((state) => {
      setTimersWindowState(state);
    });
    const unsubSync = desktopApi.onTimersSync(() => {
      setTimers(loadTimers());
      setTimersNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isTimersMode) {
      void desktopApi.getPendingTimerOrder().then((pending) => {
        if (mounted && pending) setPrefillTimerOrder(pending);
      });
      unsubPrefill = desktopApi.onTimersPrefillOrder((order) => {
        setPrefillTimerOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isTimersMode]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getUpdaterState().then((state) => {
      if (mounted && state) setUpdaterState(state);
    });
    const unsub = desktopApi.onUpdaterStateChanged((state) => {
      setUpdaterState(state);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [desktopApi]);

  const handleCheckUpdates = useCallback(() => {
    if (!desktopApi) return;
    void desktopApi.checkForUpdates().then((state) => {
      if (state) setUpdaterState(state);
    });
  }, [desktopApi]);

  const handleDownloadUpdate = useCallback(() => {
    if (!desktopApi) return;
    void desktopApi.downloadUpdate().then((state) => {
      if (state) setUpdaterState(state);
    });
  }, [desktopApi]);

  const handleInstallUpdate = useCallback(() => {
    if (!desktopApi) return;
    desktopApi.installUpdate();
  }, [desktopApi]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === WARNING_OVERRIDES_STORAGE_KEY) {
        setWarningOverrides(loadWarningOverrides());
      } else if (e.key === SETTINGS_STORAGE_KEY) {
        setSettings(loadAppSettings());
      } else if (e.key === TIMERS_STORAGE_KEY) {
        setTimers(loadTimers());
        setTimersNow(Date.now());
      } else if (e.key === STOPWATCHES_STORAGE_KEY) {
        setStopwatches(loadStopwatches());
        setStopwatchesNow(Date.now());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleSettingsChange = useCallback((next: AppSettings) => {
    setSettings(next);
    saveAppSettings(next);
  }, []);

  const commitTimers = useCallback(
    (updater: OrderTimer[] | ((prev: OrderTimer[]) => OrderTimer[])) => {
      setTimers((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveTimers(next);
        desktopApi?.notifyTimersSync();
        return next;
      });
    },
    [desktopApi]
  );

  const hasRunningTimers = useMemo(
    () => timers.some((t) => t.status === 'running'),
    [timers]
  );

  useEffect(() => {
    if (!hasRunningTimers) return;
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      setTimersNow(now);
      let newlyCompleted = false;
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.status === 'running' && t.endTime !== null && t.endTime <= now) {
            changed = true;
            newlyCompleted = true;
            return {
              ...t,
              status: 'completed' as const,
              remainingMs: 0,
              endTime: null,
            };
          }
          return t;
        });
        if (!changed) return prev;
        saveTimers(next);
        desktopApi?.notifyTimersSync();
        return next;
      });
      if (newlyCompleted && !loadTimersMuted()) {
        // Play chime only in timers window if open, or in main window when timers window is closed
        if (isTimersMode || !timersWindowState.visible) {
          playTimerChime();
        }
      }
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [hasRunningTimers, desktopApi, isTimersMode, timersWindowState.visible]);

  const handleCreateTimer = useCallback(
    (durationMs: number, label: string, order?: TimerOrderPrefill | null) => {
      const now = Date.now();
      const newTimer: OrderTimer = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        label,
        durationMs,
        remainingMs: durationMs,
        endTime: now + durationMs,
        status: 'running',
        createdAt: now,
        order: order
          ? {
              orderId: order.orderId,
              orderCode: order.orderCode,
              client: order.client,
              date: order.date,
              rawTitle: order.rawTitle,
            }
          : undefined,
      };
      setTimersNow(now);
      commitTimers((prev) => [newTimer, ...prev]);
    },
    [commitTimers]
  );

  const handlePauseTimer = useCallback(
    (id: string) => {
      const now = Date.now();
      commitTimers((prev) =>
        prev.map((t) => {
          if (t.id !== id || t.status !== 'running') return t;
          const left = t.endTime !== null ? Math.max(0, t.endTime - now) : t.remainingMs;
          return {
            ...t,
            status: left <= 0 ? 'completed' : 'paused',
            remainingMs: left,
            endTime: null,
          };
        })
      );
    },
    [commitTimers]
  );

  const handleResumeTimer = useCallback(
    (id: string) => {
      const now = Date.now();
      setTimersNow(now);
      commitTimers((prev) =>
        prev.map((t) => {
          if (t.id !== id || t.status !== 'paused' || t.remainingMs <= 0) return t;
          return {
            ...t,
            status: 'running',
            endTime: now + t.remainingMs,
          };
        })
      );
    },
    [commitTimers]
  );

  const handleResetTimer = useCallback(
    (id: string) => {
      const now = Date.now();
      setTimersNow(now);
      commitTimers((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          return {
            ...t,
            status: 'running',
            remainingMs: t.durationMs,
            endTime: now + t.durationMs,
          };
        })
      );
    },
    [commitTimers]
  );

  const handleAddTimerTime = useCallback(
    (id: string, addMs: number) => {
      const now = Date.now();
      setTimersNow(now);
      commitTimers((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          if (t.status === 'running' && t.endTime !== null) {
            return {
              ...t,
              durationMs: t.durationMs + addMs,
              endTime: t.endTime + addMs,
            };
          }
          if (t.status === 'completed') {
            return {
              ...t,
              status: 'running',
              durationMs: Math.max(t.durationMs, addMs),
              remainingMs: addMs,
              endTime: now + addMs,
            };
          }
          return {
            ...t,
            durationMs: t.durationMs + addMs,
            remainingMs: t.remainingMs + addMs,
          };
        })
      );
    },
    [commitTimers]
  );

  const handleDeleteTimer = useCallback(
    (id: string) => {
      commitTimers((prev) => prev.filter((t) => t.id !== id));
    },
    [commitTimers]
  );

  const handleAttachOrderToTimer = useCallback(
    (id: string, order: TimerOrderPrefill | null) => {
      commitTimers((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          return {
            ...t,
            order: order
              ? {
                  orderId: order.orderId,
                  orderCode: order.orderCode,
                  client: order.client,
                  date: order.date,
                  rawTitle: order.rawTitle,
                }
              : undefined,
          };
        })
      );
    },
    [commitTimers]
  );

  const handleOpenTimers = useCallback(() => {
    if (desktopApi) {
      desktopApi.openTimersWindow(null);
      return;
    }
    setIsTimersModalOpen(true);
  }, [desktopApi]);

  const handleOpenOrderTimer = useCallback(
    (entry: OrderEntry) => {
      const prefill: TimerOrderPrefill = {
        orderId: entry.id,
        orderCode: formatOrderCode(entry),
        client: entry.client,
        date: entry.date,
        rawTitle: entry.rawTitle,
      };
      if (desktopApi) {
        desktopApi.openTimersWindow(prefill);
        return;
      }
      setPrefillTimerOrder(prefill);
      setIsTimersModalOpen(true);
    },
    [desktopApi]
  );

  const handleToggleTimersAlwaysOnTop = useCallback(() => {
    if (desktopApi) {
      void desktopApi.setTimersAlwaysOnTop(!timersWindowState.alwaysOnTop);
    }
  }, [desktopApi, timersWindowState.alwaysOnTop]);

  const activeTimersCount = useMemo(
    () => timers.filter((t) => t.status === 'running').length,
    [timers]
  );

  const hasCompletedTimers = useMemo(
    () => timers.some((t) => t.status === 'completed'),
    [timers]
  );

  const commitStopwatches = useCallback(
    (updater: OrderStopwatch[] | ((prev: OrderStopwatch[]) => OrderStopwatch[])) => {
      setStopwatches((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveStopwatches(next);
        desktopApi?.notifyStopwatchesSync();
        return next;
      });
    },
    [desktopApi]
  );

  const hasRunningStopwatches = useMemo(
    () => stopwatches.some((s) => s.status === 'running'),
    [stopwatches]
  );

  useEffect(() => {
    if (!hasRunningStopwatches) return;
    const intervalId = window.setInterval(() => {
      setStopwatchesNow(Date.now());
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [hasRunningStopwatches]);

  const handleStartStopwatch = useCallback(
    (label: string, order?: TimerOrderPrefill | null) => {
      const now = Date.now();
      const newSw: OrderStopwatch = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        label,
        elapsedMs: 0,
        startedAt: now,
        status: 'running',
        createdAt: now,
        completedAt: null,
        order: order
          ? {
              orderId: order.orderId,
              orderCode: order.orderCode,
              client: order.client,
              date: order.date,
              rawTitle: order.rawTitle,
            }
          : undefined,
      };
      setStopwatchesNow(now);
      commitStopwatches((prev) => [newSw, ...prev]);
    },
    [commitStopwatches]
  );

  const handlePauseStopwatch = useCallback(
    (id: string) => {
      const now = Date.now();
      commitStopwatches((prev) =>
        prev.map((s) => {
          if (s.id !== id || s.status !== 'running') return s;
          const total =
            s.startedAt !== null ? s.elapsedMs + Math.max(0, now - s.startedAt) : s.elapsedMs;
          return {
            ...s,
            status: 'paused',
            elapsedMs: total,
            startedAt: null,
          };
        })
      );
    },
    [commitStopwatches]
  );

  const handleResumeStopwatch = useCallback(
    (id: string) => {
      const now = Date.now();
      setStopwatchesNow(now);
      commitStopwatches((prev) =>
        prev.map((s) => {
          if (s.id !== id || s.status === 'running') return s;
          return {
            ...s,
            status: 'running',
            startedAt: now,
            completedAt: null,
          };
        })
      );
    },
    [commitStopwatches]
  );

  const handleCompleteStopwatch = useCallback(
    (id: string) => {
      const now = Date.now();
      setStopwatchesNow(now);
      commitStopwatches((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const total =
            s.status === 'running' && s.startedAt !== null
              ? s.elapsedMs + Math.max(0, now - s.startedAt)
              : s.elapsedMs;
          return {
            ...s,
            status: 'completed',
            elapsedMs: total,
            startedAt: null,
            completedAt: now,
          };
        })
      );
    },
    [commitStopwatches]
  );

  const handleResetStopwatch = useCallback(
    (id: string) => {
      commitStopwatches((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          return {
            ...s,
            status: 'paused',
            elapsedMs: 0,
            startedAt: null,
            completedAt: null,
          };
        })
      );
    },
    [commitStopwatches]
  );

  const handleDeleteStopwatch = useCallback(
    (id: string) => {
      commitStopwatches((prev) => prev.filter((s) => s.id !== id));
    },
    [commitStopwatches]
  );

  const handleAttachOrderToStopwatch = useCallback(
    (id: string, order: TimerOrderPrefill | null) => {
      commitStopwatches((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          return {
            ...s,
            order: order
              ? {
                  orderId: order.orderId,
                  orderCode: order.orderCode,
                  client: order.client,
                  date: order.date,
                  rawTitle: order.rawTitle,
                }
              : undefined,
          };
        })
      );
    },
    [commitStopwatches]
  );

  const handleOpenStopwatches = useCallback(() => {
    if (desktopApi) {
      desktopApi.openStopwatchesWindow(null);
      return;
    }
    setIsStopwatchesModalOpen(true);
  }, [desktopApi]);

  const handleOpenOrderStopwatch = useCallback(
    (entry: OrderEntry) => {
      const prefill: TimerOrderPrefill = {
        orderId: entry.id,
        orderCode: formatOrderCode(entry),
        client: entry.client,
        date: entry.date,
        rawTitle: entry.rawTitle,
      };
      if (desktopApi) {
        desktopApi.openStopwatchesWindow(prefill);
        return;
      }
      setPrefillStopwatchOrder(prefill);
      setIsStopwatchesModalOpen(true);
    },
    [desktopApi]
  );

  const handleToggleStopwatchesAlwaysOnTop = useCallback(() => {
    if (desktopApi) {
      void desktopApi.setStopwatchesAlwaysOnTop(!stopwatchesWindowState.alwaysOnTop);
    }
  }, [desktopApi, stopwatchesWindowState.alwaysOnTop]);

  const activeStopwatchesCount = useMemo(
    () => stopwatches.filter((s) => s.status === 'running').length,
    [stopwatches]
  );

  const addToast = useCallback((text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  }, []);

  const handleConfirmQuickCapture = useCallback(
    async (target: CaptureTarget, blockText: string) => {
      if (!desktopApi) return;
      setIsCapturing(true);
      try {
        const res = await desktopApi.appendCapturedEntry(target, blockText);
        if (res.ok) {
          if (isCaptureMode) {
            desktopApi.closeCaptureWindow();
            return;
          }
          const sectionName = target === 'defects' ? 'Брак' : 'Замовлення';
          addToast(`Додано в ${sectionName} (${res.fileName ?? 'сьогодні'})`);
          setCapturePayload(null);
        } else {
          try {
            await navigator.clipboard.writeText(blockText);
            addToast(`${res.error || 'Помилка запису'} · скопійовано в буфер`);
          } catch {
            addToast(res.error || 'Не вдалося записати у файл Obsidian');
          }
        }
      } finally {
        setIsCapturing(false);
      }
    },
    [addToast, desktopApi, isCaptureMode]
  );

  const handleEnsureTodayTemplate = useCallback(async () => {
    if (!desktopApi) return;
    const res = await desktopApi.ensureTodayTemplate();
    if (!res.ok) {
      addToast(res.error || 'Не вдалося створити шаблон');
      return;
    }
    if (res.created) {
      addToast(`Створено шаблон ${res.fileName}`);
    } else {
      addToast(`Файл ${res.fileName} вже існує`);
    }
  }, [addToast, desktopApi]);

  const handlePickDailyTemplate = useCallback(async () => {
    if (!desktopApi) return;
    const picked = await desktopApi.pickDailyTemplate();
    if (!picked) return;
    setSettings((prev) => {
      const next: AppSettings = { ...prev, dailyTemplatePath: picked.filePath };
      saveAppSettings(next);
      return next;
    });
    addToast(`Обрано шаблон: ${picked.fileName}`);
  }, [addToast, desktopApi]);

  const handleClearDailyTemplate = useCallback(async () => {
    if (!desktopApi) return;
    await desktopApi.clearDailyTemplate();
    setSettings((prev) => {
      const next: AppSettings = { ...prev, dailyTemplatePath: '' };
      saveAppSettings(next);
      return next;
    });
    addToast('Повернуто стандартний шаблон');
  }, [addToast, desktopApi]);

  const handleOpenCreateFoldersPicker = useCallback(async () => {
    if (!desktopApi) return;
    const picked = await desktopApi.pickFolderForWorkStructure();
    if (!picked) return;
    setCreateFoldersPayload(picked);
  }, [desktopApi]);

  const handleSelectWorkFolderTemplate = useCallback((templateId: string) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, lastWorkFolderTemplateId: templateId };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleToggleOpenCreatedFolder = useCallback((open: boolean) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, openCreatedWorkFolder: open };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleConfirmCreateFolders = useCallback(
    async (
      basePath: string,
      dateSubfolder: string | null,
      folders: string[],
      openAfterCreate: boolean
    ) => {
      if (!desktopApi) return;
      setIsCreatingFolders(true);
      try {
        const res = await desktopApi.createWorkFolders(
          basePath,
          dateSubfolder,
          folders,
          openAfterCreate
        );
        if (res.ok) {
          if (isStopwatchesMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <StopwatchesView
          standalone
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => desktopApi?.closeStopwatchesWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isTimersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <TimersView
          standalone
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => desktopApi?.closeTimersWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isStopwatchesMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <StopwatchesView
          standalone
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => desktopApi?.closeStopwatchesWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isTimersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <TimersView
          standalone
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => desktopApi?.closeTimersWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isCreateFoldersMode) {
            desktopApi.closeCreateFoldersWindow();
            return;
          }
          addToast('Робочі папки створено');
          setCreateFoldersPayload(null);
        } else {
          addToast(res.error || 'Не вдалося створити робочі папки');
        }
      } finally {
        setIsCreatingFolders(false);
      }
    },
    [addToast, desktopApi, isCreateFoldersMode]
  );

  const handleToggleContextMenu = useCallback(
    async (enabled: boolean) => {
      if (!desktopApi) return;
      const res = await desktopApi.setContextMenuEnabled(enabled);
      if (!res.ok) {
        addToast(res.error || 'Не вдалося оновити контекстне меню');
        return;
      }
      setSettings((prev) => {
        const next: AppSettings = { ...prev, contextMenuEnabled: res.enabled };
        saveAppSettings(next);
        return next;
      });
      addToast(
        res.enabled
          ? 'Додано пункти OrderPulse у меню ПКМ на папці'
          : 'Прибрано пункти OrderPulse із меню ПКМ'
      );
    },
    [addToast, desktopApi]
  );

  const loadFromAdapter = useCallback(async (adapter: OrdersSourceAdapter, isRefresh = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const loadedFiles = await adapter.loadAllRawFiles();
      setRawFiles(loadedFiles);
      setSourceLabel(adapter.getSourceLabel());
      setLastUpdatedLabel(isRefresh ? formatTimeHm(new Date()) : 'щойно');
    } catch (err) {
      const detail =
        err instanceof Error && err.message
          ? err.message
          : 'Не вдалося прочитати файли замовлень.';
      setErrorMsg(detail);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!desktopApi) return;
    let mounted = true;
    void desktopApi.getStopwatchesState().then((state) => {
      if (mounted && state) setStopwatchesWindowState(state);
    });
    const unsubState = desktopApi.onStopwatchesStateChanged((state) => {
      setStopwatchesWindowState(state);
    });
    const unsubSync = desktopApi.onStopwatchesSync(() => {
      setStopwatches(loadStopwatches());
      setStopwatchesNow(Date.now());
    });
    let unsubPrefill: (() => void) | undefined;
    if (isStopwatchesMode) {
      void desktopApi.getPendingStopwatchOrder().then((pending) => {
        if (mounted && pending) setPrefillStopwatchOrder(pending);
      });
      unsubPrefill = desktopApi.onStopwatchesPrefillOrder((order) => {
        setPrefillStopwatchOrder(order);
      });
    }
    return () => {
      mounted = false;
      unsubState();
      unsubSync();
      unsubPrefill?.();
    };
  }, [desktopApi, isStopwatchesMode]);

  useEffect(() => {
    if (!desktopApi) return;
    void loadFromAdapter(nativeAdapterRef.current, false);
    const unsub = desktopApi.onOrdersChanged(() => {
      void loadFromAdapter(nativeAdapterRef.current, true);
    });
    return unsub;
  }, [desktopApi, loadFromAdapter]);

  const handlePickFolder = useCallback(async () => {
    setErrorMsg(null);
    try {
      const targetAdapter = desktopApi ? nativeAdapterRef.current : fsAdapterRef.current;
      const picked = await targetAdapter.pickFolder();
      if (!picked) return;

      setActiveAdapter(targetAdapter);
      setSelectedBucketKey(null);
      setFocusedDayDate(null);
      setFocusedMonth(null);
      setShowDefectsOnly(false);
      await loadFromAdapter(targetAdapter, true);
    } catch (err) {
      const detail =
        err instanceof Error && err.message
          ? err.message
          : 'Помилка доступу до обраної папки.';
      setErrorMsg(detail);
    }
  }, [desktopApi, loadFromAdapter]);

  const handleOpenNetworkPath = useCallback(
    async (networkPath: string) => {
      if (!desktopApi) return;
      const res = await desktopApi.openNetworkPath(networkPath);
      if (!res.ok) {
        addToast(res.error || 'Не вдалося відкрити папку');
      }
    },
    [addToast, desktopApi]
  );

  const handleMutateOrderEntry = useCallback(
    async (mutation: OrderEntryMutation): Promise<boolean> => {
      if (!desktopApi) {
        addToast('Редагування .md-файлів доступне у Windows-додатку');
        return false;
      }
      const res = await desktopApi.mutateOrderEntry(mutation);
      if (!res.ok) {
        addToast(res.error || 'Не вдалося оновити запис');
        return false;
      }
      if (mutation.action === 'delete') {
        addToast('Запис видалено');
      } else if (mutation.action === 'set-amount') {
        addToast(mutation.amount !== null ? 'Суму збережено' : 'Суму прибрано');
      } else if (mutation.action === 'set-note') {
        const hasContent = Boolean(mutation.note || mutation.extraPath);
        addToast(hasContent ? 'Нотатку збережено' : 'Нотатку прибрано');
      } else {
        addToast('Запис оновлено');
      }
      return true;
    },
    [addToast, desktopApi]
  );

  const handleOpenInObsidian = useCallback(
    async (fileName: string) => {
      if (desktopApi) {
        const res = await desktopApi.openInObsidian(fileName);
        if (!res.ok) {
          addToast(res.error || 'Не вдалося відкрити файл в Obsidian');
        }
        return;
      }

      const uri = `obsidian://open?vault=Obsidian&file=${encodeURIComponent(
        `Work/Замовлення/${fileName}`
      )}`;
      const link = document.createElement('a');
      link.href = uri;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
    },
    [addToast, desktopApi]
  );

  const handleRefresh = useCallback(async () => {
    if (activeAdapter.getSourceLabel() === 'Папку не обрано') {
      await handlePickFolder();
      return;
    }
    await loadFromAdapter(activeAdapter, true);
  }, [activeAdapter, handlePickFolder, loadFromAdapter]);

  const handlePeriodChange = useCallback((nextPeriod: PeriodWindow) => {
    setPeriod(nextPeriod);
    setSelectedBucketKey(null);
    setFocusedDayDate(null);
    if (nextPeriod !== 'month') {
      setFocusedMonth(null);
    }
  }, []);

  const days = useMemo(
    () =>
      rawFiles
        .map((f) => parseOrderDayMarkdown(f.fileName, f.content, settings.parserRules))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [rawFiles, settings.parserRules]
  );

  const {
    resolvedDays,
    activeWarnings,
    ignoredWarnings,
    acceptedWarnings,
  } = useMemo(
    () => applyWarningOverrides(days, warningOverrides),
    [days, warningOverrides]
  );

  const { minAvailableMonth, latestAvailableMonth } = useMemo(() => {
    const latestIso = getReferenceEndDate(resolvedDays);
    const latestMm = latestIso.slice(0, 7);
    let minMm = latestMm;
    for (const day of resolvedDays) {
      if (day.positionCount > 0 || day.defects.length > 0) {
        const mm = day.date.slice(0, 7);
        if (mm < minMm) minMm = mm;
      }
    }
    return { minAvailableMonth: minMm, latestAvailableMonth: latestMm };
  }, [resolvedDays]);

  const activeMonth = focusedMonth ?? latestAvailableMonth;
  const canPrevMonth = resolvedDays.length > 0 && activeMonth > minAvailableMonth;
  const canNextMonth = resolvedDays.length > 0 && activeMonth < latestAvailableMonth;

  const handlePrevMonth = useCallback(() => {
    const prev = shiftYearMonth(activeMonth, -1);
    if (prev < minAvailableMonth) return;
    setFocusedMonth(prev);
    setSelectedBucketKey(null);
  }, [activeMonth, minAvailableMonth]);

  const handleNextMonth = useCallback(() => {
    const next = shiftYearMonth(activeMonth, 1);
    if (next >= latestAvailableMonth) {
      setFocusedMonth(null);
    } else {
      setFocusedMonth(next);
    }
    setSelectedBucketKey(null);
  }, [activeMonth, latestAvailableMonth]);

  const handleResetMonth = useCallback(() => {
    setFocusedMonth(null);
    setSelectedBucketKey(null);
  }, []);

  const analytics = useMemo(
    () =>
      buildAnalytics(
        resolvedDays,
        period,
        countMode,
        focusedDayDate,
        settings,
        period === 'month' ? focusedMonth : null
      ),
    [resolvedDays, period, countMode, focusedDayDate, settings, focusedMonth]
  );

  const formattedLastUpdated = useMemo(() => {
    if (/^\d{2}:\d{2}$/.test(lastUpdatedLabel)) {
      return formatTimeDisplay(lastUpdatedLabel, settings.timeFormat);
    }
    return lastUpdatedLabel;
  }, [lastUpdatedLabel, settings.timeFormat]);

  const handleIgnoreWarning = useCallback(
    (warningKey: string) => {
      setWarningOverrides((prev) => {
        const next: WarningOverridesMap = { ...prev, [warningKey]: 'ignored' };
        saveWarningOverrides(next);
        return next;
      });
      addToast('Запис перенесено в ігноровані');
    },
    [addToast]
  );

  const handleAcceptWarning = useCallback(
    (warningKey: string) => {
      setWarningOverrides((prev) => {
        const next: WarningOverridesMap = { ...prev, [warningKey]: 'accepted' };
        saveWarningOverrides(next);
        return next;
      });
      addToast('Запис прийнято в статистику');
    },
    [addToast]
  );

  const handleResetWarning = useCallback(
    (warningKey: string) => {
      setWarningOverrides((prev) => {
        const next: WarningOverridesMap = { ...prev };
        delete next[warningKey];
        saveWarningOverrides(next);
        return next;
      });
      addToast('Запис повернуто в попередження');
    },
    [addToast]
  );

  const selectedBucket = useMemo(() => {
    if (!selectedBucketKey) return null;
    return analytics.buckets.find((b) => b.key === selectedBucketKey) ?? null;
  }, [analytics.buckets, selectedBucketKey]);

  const recentOrdersForTimers = useMemo(() => {
    const list: OrderEntry[] = [];
    for (const day of resolvedDays) {
      for (const order of day.orders) {
        list.push(order);
        if (list.length >= 60) return list;
      }
    }
    return list;
  }, [resolvedDays]);

  const handleSelectBucket = useCallback((key: string | null) => {
    setSelectedBucketKey(key);
    if (key !== null) {
      setListScope('period');
    }
  }, []);

  const handleDrillDownDay = useCallback((isoDate: string) => {
    setFocusedDayDate(isoDate);
    setPeriod('day');
    setSelectedBucketKey(null);
    setListScope('period');
  }, []);

  const handleClearFocusedDay = useCallback(() => {
    setFocusedDayDate(null);
    setSelectedBucketKey(null);
  }, []);

  const handleToggleDefects = useCallback(() => {
    setShowDefectsOnly((prev) => !prev);
  }, []);

  const handleToggleDefectsChart = useCallback(() => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        showDefectsChart: !prev.showDefectsChart,
      };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleToggleAmountChart = useCallback(() => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        showAmountChart: !prev.showAmountChart,
      };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleScopeChange = useCallback((scope: ListScope) => {
    setListScope(scope);
    if (scope === 'all') {
      setSelectedBucketKey(null);
    }
  }, []);

  useEffect(() => {
    const syncWidgetMode = () => {
      setIsWidgetMode(detectWidgetMode());
    };
    window.addEventListener('hashchange', syncWidgetMode);
    window.addEventListener('popstate', syncWidgetMode);
    return () => {
      window.removeEventListener('hashchange', syncWidgetMode);
      window.removeEventListener('popstate', syncWidgetMode);
    };
  }, []);

  const handleOpenWidget = useCallback(() => {
    if (desktopApi) {
      void desktopApi.toggleWidget();
      return;
    }
    window.location.hash = '#widget';
    setIsWidgetMode(true);
  }, [desktopApi]);

  const handleExitWidget = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('widget');
    url.hash = '';
    window.history.replaceState(null, '', url.toString());
    setIsWidgetMode(false);
  }, []);

  if (isStopwatchesMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <StopwatchesView
          standalone
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => desktopApi?.closeStopwatchesWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isTimersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <TimersView
          standalone
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => desktopApi?.closeTimersWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isStopwatchesMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <StopwatchesView
          standalone
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => desktopApi?.closeStopwatchesWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isTimersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <TimersView
          standalone
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => desktopApi?.closeTimersWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isStopwatchesMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <StopwatchesView
          standalone
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => desktopApi?.closeStopwatchesWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isTimersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <TimersView
          standalone
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => desktopApi?.closeTimersWindow()}
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isCreateFoldersMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <CreateFoldersModal
          standalone
          payload={createFoldersPayload}
          templates={settings.workFolderTemplates}
          initialTemplateId={settings.lastWorkFolderTemplateId}
          openAfterCreate={settings.openCreatedWorkFolder}
          isSubmitting={isCreatingFolders}
          onSelectTemplate={handleSelectWorkFolderTemplate}
          onToggleOpenAfterCreate={handleToggleOpenCreatedFolder}
          onConfirm={handleConfirmCreateFolders}
          onClose={() => desktopApi?.closeCreateFoldersWindow()}
          onResizeWindow={
            desktopApi
              ? (height) => desktopApi.resizeCreateFoldersWindow(height)
              : undefined
          }
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isCaptureMode) {
    return (
      <div className="h-screen w-screen bg-[#0E1014] text-[#F4F4F5] overflow-hidden">
        <QuickCaptureModal
          standalone
          payload={capturePayload}
          isSubmitting={isCapturing}
          promptAmountOnCapture={settings.promptAmountOnCapture}
          promptCheckPathOnCapture={settings.promptCheckPathOnCapture}
          onGetSelectedExplorerFolder={
            desktopApi ? () => desktopApi.getSelectedExplorerFolder() : undefined
          }
          onConfirm={handleConfirmQuickCapture}
          onClose={() => desktopApi?.closeCaptureWindow()}
          onResizeWindow={
            desktopApi
              ? (height) => desktopApi.resizeCaptureWindow(height)
              : undefined
          }
        />
        <ToastContainer toasts={toasts} />
      </div>
    );
  }

  if (isWidgetMode) {
    return (
      <DesktopWidgetView
        days={resolvedDays}
        settings={settings}
        isLoading={isLoading}
        onPickFolder={handlePickFolder}
        onExitWidget={handleExitWidget}
      />
    );
  }

  return (
    <div className="min-h-screen lg:h-screen bg-[#050505] text-[#F4F4F5] flex flex-col lg:overflow-hidden">
      <TitleBar
        onOpenWidget={handleOpenWidget}
        onOpenTimers={handleOpenTimers}
        activeTimersCount={activeTimersCount}
        hasCompletedTimers={hasCompletedTimers}
        onOpenStopwatches={handleOpenStopwatches}
        activeStopwatchesCount={activeStopwatchesCount}
        updaterState={updaterState}
        onOpenUpdater={() => setIsSettingsOpen(true)}
      />

      {isSettingsOpen ? (
        <SettingsView
          settings={settings}
          sourceLabel={sourceLabel}
          updaterState={updaterState}
          onChange={handleSettingsChange}
          onBack={() => setIsSettingsOpen(false)}
          onPickFolder={handlePickFolder}
          onNotify={addToast}
          onCheckUpdates={desktopApi ? handleCheckUpdates : undefined}
          onDownloadUpdate={desktopApi ? handleDownloadUpdate : undefined}
          onInstallUpdate={desktopApi ? handleInstallUpdate : undefined}
          onEnsureTodayTemplate={desktopApi ? handleEnsureTodayTemplate : undefined}
          onPickDailyTemplate={desktopApi ? handlePickDailyTemplate : undefined}
          onClearDailyTemplate={desktopApi ? handleClearDailyTemplate : undefined}
          onToggleContextMenu={desktopApi ? handleToggleContextMenu : undefined}
          onCreateWorkFolders={desktopApi ? handleOpenCreateFoldersPicker : undefined}
        />
      ) : (
        <main className="flex-1 min-h-0 flex flex-col gap-3.5 px-5 py-4 max-w-[1600px] w-full mx-auto">
          <HeaderBar
            sourceLabel={sourceLabel}
            totalDaysCount={resolvedDays.length}
            lastUpdatedLabel={formattedLastUpdated}
            period={period}
            countMode={countMode}
            warnings={activeWarnings}
            ignoredWarnings={ignoredWarnings}
            acceptedWarnings={acceptedWarnings}
            isLoading={isLoading}
            onPickFolder={handlePickFolder}
            onRefresh={handleRefresh}
            onPeriodChange={handlePeriodChange}
            onCountModeChange={setCountMode}
            onIgnoreWarning={handleIgnoreWarning}
            onAcceptWarning={handleAcceptWarning}
            onResetWarning={handleResetWarning}
            onOpenInObsidian={handleOpenInObsidian}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 bg-[#151820] border border-[#D97706]/40 rounded-[9px] px-4 py-2.5 text-[12.5px] text-[#F4F4F5] shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0" />
                <span className="truncate">{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={handlePickFolder}
                className="px-2.5 py-1 rounded-[6px] text-[12px] font-medium bg-[#0E1014] border border-[#1E212B] hover:border-[#06B6D4]/50 transition-colors shrink-0"
              >
                Обрати іншу папку
              </button>
            </div>
          )}

          <KpiRow
            kpi={analytics.kpi}
            period={period}
            isLoading={isLoading}
            showDefectsOnly={showDefectsOnly}
            onToggleDefects={handleToggleDefects}
          />

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <ProductivityChart
              buckets={analytics.buckets}
              subtitleRange={analytics.kpi.subtitleRange}
              period={period}
              selectedBucketKey={selectedBucketKey}
              focusedDayDate={focusedDayDate}
              activeMonth={activeMonth}
              isCustomMonth={focusedMonth !== null}
              canPrevMonth={canPrevMonth}
              canNextMonth={canNextMonth}
              avgPerWorkingDay={analytics.kpi.avgPerWorkingDay}
              avgAmountPerDay={analytics.kpi.ordersAmountAvgPerDay}
              hasMissingTimestamps={analytics.hasMissingTimestamps}
              hasData={days.length > 0}
              isLoading={isLoading}
              showDefectsChart={settings.showDefectsChart}
              showAmountChart={settings.showAmountChart}
              onSelectBucket={handleSelectBucket}
              onDrillDownDay={handleDrillDownDay}
              onClearFocusedDay={handleClearFocusedDay}
              onPrevMonth={handlePrevMonth}
              onNextMonth={handleNextMonth}
              onResetMonth={handleResetMonth}
              onToggleDefectsChart={handleToggleDefectsChart}
              onToggleAmountChart={handleToggleAmountChart}
            />

            <OrdersListPanel
              allDays={resolvedDays}
              periodDays={analytics.periodDays}
              referenceEndDate={analytics.referenceEndDate}
              countMode={countMode}
              listScope={listScope}
              selectedBucket={selectedBucket}
              showDefectsOnly={showDefectsOnly}
              timeFormat={settings.timeFormat}
              isLoading={isLoading}
              timers={timers}
              timersNow={timersNow}
              stopwatches={stopwatches}
              stopwatchesNow={stopwatchesNow}
              onScopeChange={handleScopeChange}
              onClearBucket={() => setSelectedBucketKey(null)}
              onSetShowDefectsOnly={setShowDefectsOnly}
              onPickFolder={handlePickFolder}
              onOpenPath={desktopApi ? handleOpenNetworkPath : undefined}
              onMutateEntry={handleMutateOrderEntry}
              onOpenOrderTimer={handleOpenOrderTimer}
              onOpenOrderStopwatch={handleOpenOrderStopwatch}
              onCopySuccess={addToast}
            />
          </div>
        </main>
      )}

      <QuickCaptureModal
        payload={capturePayload}
        isSubmitting={isCapturing}
        promptAmountOnCapture={settings.promptAmountOnCapture}
        promptCheckPathOnCapture={settings.promptCheckPathOnCapture}
        onGetSelectedExplorerFolder={
          desktopApi ? () => desktopApi.getSelectedExplorerFolder() : undefined
        }
        onConfirm={handleConfirmQuickCapture}
        onClose={() => setCapturePayload(null)}
      />

      <CreateFoldersModal
        payload={createFoldersPayload}
        templates={settings.workFolderTemplates}
        initialTemplateId={settings.lastWorkFolderTemplateId}
        openAfterCreate={settings.openCreatedWorkFolder}
        isSubmitting={isCreatingFolders}
        onSelectTemplate={handleSelectWorkFolderTemplate}
        onToggleOpenAfterCreate={handleToggleOpenCreatedFolder}
        onConfirm={handleConfirmCreateFolders}
        onClose={() => setCreateFoldersPayload(null)}
      />

      {isStopwatchesModalOpen && (
        <StopwatchesView
          stopwatches={stopwatches}
          now={stopwatchesNow}
          alwaysOnTop={stopwatchesWindowState.alwaysOnTop}
          prefillOrder={prefillStopwatchOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillStopwatchOrder(null)}
          onToggleAlwaysOnTop={
            desktopApi ? handleToggleStopwatchesAlwaysOnTop : undefined
          }
          onCompactModeChange={
            desktopApi
              ? (compact, height) =>
                  desktopApi.setStopwatchesCompactMode(compact, height)
              : undefined
          }
          onStartStopwatch={handleStartStopwatch}
          onPauseStopwatch={handlePauseStopwatch}
          onResumeStopwatch={handleResumeStopwatch}
          onCompleteStopwatch={handleCompleteStopwatch}
          onResetStopwatch={handleResetStopwatch}
          onAttachOrder={handleAttachOrderToStopwatch}
          onDeleteStopwatch={handleDeleteStopwatch}
          onClose={() => {
            setIsStopwatchesModalOpen(false);
            setPrefillStopwatchOrder(null);
          }}
        />
      )}

      {isTimersModalOpen && (
        <TimersView
          timers={timers}
          now={timersNow}
          alwaysOnTop={timersWindowState.alwaysOnTop}
          prefillOrder={prefillTimerOrder}
          recentOrders={recentOrdersForTimers}
          onClearPrefillOrder={() => setPrefillTimerOrder(null)}
          onToggleAlwaysOnTop={desktopApi ? handleToggleTimersAlwaysOnTop : undefined}
          onCompactModeChange={
            desktopApi
              ? (compact, height) => desktopApi.setTimersCompactMode(compact, height)
              : undefined
          }
          onCreateTimer={handleCreateTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onResetTimer={handleResetTimer}
          onAddTime={handleAddTimerTime}
          onAttachOrder={handleAttachOrderToTimer}
          onDeleteTimer={handleDeleteTimer}
          onClose={() => {
            setIsTimersModalOpen(false);
            setPrefillTimerOrder(null);
          }}
        />
      )}

      <ToastContainer toasts={toasts} />
    </div>
  );
}

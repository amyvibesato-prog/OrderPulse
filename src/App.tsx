import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { HeaderBar } from './components/HeaderBar';
import { KpiRow } from './components/KpiRow';
import { OrdersListPanel } from './components/OrdersListPanel';
import { ProductivityChart } from './components/ProductivityChart';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import {
  FileSystemSourceAdapter,
  SampleSourceAdapter,
  type OrdersSourceAdapter,
} from './storage/OrdersSourceAdapter';
import type {
  CountMode,
  DayRecord,
  ListScope,
  PeriodWindow,
  ToastMessage,
} from './types/orders';
import { buildAnalytics } from './utils/analytics';

function formatTimeHm(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function App() {
  const sampleAdapterRef = useRef<OrdersSourceAdapter>(new SampleSourceAdapter());
  const fsAdapterRef = useRef<FileSystemSourceAdapter>(new FileSystemSourceAdapter());

  const [activeAdapter, setActiveAdapter] = useState<OrdersSourceAdapter>(
    () => sampleAdapterRef.current
  );
  const [days, setDays] = useState<DayRecord[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>(() =>
    sampleAdapterRef.current.getSourceLabel()
  );
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('щойно');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodWindow>('month');
  const [countMode, setCountMode] = useState<CountMode>('positions');
  const [listScope, setListScope] = useState<ListScope>('period');
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  }, []);

  const loadFromAdapter = useCallback(async (adapter: OrdersSourceAdapter, isRefresh = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const loadedDays = await adapter.loadAllDays();
      setDays(loadedDays);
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
    void loadFromAdapter(sampleAdapterRef.current, false);
  }, [loadFromAdapter]);

  const handlePickFolder = useCallback(async () => {
    setErrorMsg(null);
    try {
      const picked = await fsAdapterRef.current.pickFolder();
      if (!picked) return;

      const fsAdapter = fsAdapterRef.current;
      setActiveAdapter(fsAdapter);
      setSelectedBucketKey(null);
      await loadFromAdapter(fsAdapter, true);
    } catch (err) {
      const detail =
        err instanceof Error && err.message
          ? err.message
          : 'Помилка доступу до обраної папки.';
      setErrorMsg(detail);
    }
  }, [loadFromAdapter]);

  const handleRefresh = useCallback(async () => {
    await loadFromAdapter(activeAdapter, true);
  }, [activeAdapter, loadFromAdapter]);

  const handlePeriodChange = useCallback((nextPeriod: PeriodWindow) => {
    setPeriod(nextPeriod);
    setSelectedBucketKey(null);
  }, []);

  const analytics = useMemo(
    () => buildAnalytics(days, period, countMode),
    [days, period, countMode]
  );

  const selectedBucket = useMemo(() => {
    if (!selectedBucketKey) return null;
    return analytics.buckets.find((b) => b.key === selectedBucketKey) ?? null;
  }, [analytics.buckets, selectedBucketKey]);

  const handleSelectBucket = useCallback((key: string | null) => {
    setSelectedBucketKey(key);
    if (key !== null) {
      setListScope('period');
    }
  }, []);

  const handleScopeChange = useCallback((scope: ListScope) => {
    setListScope(scope);
    if (scope === 'all') {
      setSelectedBucketKey(null);
    }
  }, []);

  return (
    <div className="min-h-screen lg:h-screen bg-[#050505] text-[#F4F4F5] flex flex-col lg:overflow-hidden">
      <TitleBar />

      <main className="flex-1 min-h-0 flex flex-col gap-3.5 px-5 py-4 max-w-[1600px] w-full mx-auto">
        <HeaderBar
          sourceLabel={sourceLabel}
          totalDaysCount={days.length}
          lastUpdatedLabel={lastUpdatedLabel}
          period={period}
          countMode={countMode}
          isLoading={isLoading}
          onPickFolder={handlePickFolder}
          onRefresh={handleRefresh}
          onPeriodChange={handlePeriodChange}
          onCountModeChange={setCountMode}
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

        <KpiRow kpi={analytics.kpi} period={period} isLoading={isLoading} />

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <ProductivityChart
            buckets={analytics.buckets}
            subtitleRange={analytics.kpi.subtitleRange}
            period={period}
            selectedBucketKey={selectedBucketKey}
            hasMissingTimestamps={analytics.hasMissingTimestamps}
            isLoading={isLoading}
            onSelectBucket={handleSelectBucket}
          />

          <OrdersListPanel
            allDays={days}
            periodDays={analytics.periodDays}
            referenceEndDate={analytics.referenceEndDate}
            countMode={countMode}
            listScope={listScope}
            selectedBucket={selectedBucket}
            isLoading={isLoading}
            onScopeChange={handleScopeChange}
            onClearBucket={() => setSelectedBucketKey(null)}
            onCopySuccess={addToast}
          />
        </div>
      </main>

      <ToastContainer toasts={toasts} />
    </div>
  );
}

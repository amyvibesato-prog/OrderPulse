import { useMemo, useState } from 'react';
import { Unlink } from 'lucide-react';
import type { TimerOrderPrefill } from '../types/desktopBridge';
import type { OrderEntry } from '../types/orders';
import { formatOrderCode } from '../utils/ordersParser';

interface OrderAttachPickerProps {
  orders: OrderEntry[];
  accent?: 'cyan' | 'emerald';
  hasAttached?: boolean;
  onSelect: (order: TimerOrderPrefill) => void;
  onDetach?: () => void;
  onClose?: () => void;
}

export function OrderAttachPicker({
  orders,
  accent = 'cyan',
  hasAttached = false,
  onSelect,
  onDetach,
  onClose,
}: OrderAttachPickerProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const slice = orders.slice(0, 80);
    if (!q) return slice.slice(0, 15);
    return slice
      .filter((o) => {
        const code = formatOrderCode(o).toLowerCase();
        return (
          code.includes(q) ||
          o.client.toLowerCase().includes(q) ||
          o.rawTitle.toLowerCase().includes(q)
        );
      })
      .slice(0, 15);
  }, [orders, query]);

  const focusBorderClass =
    accent === 'emerald' ? 'focus:border-[#10B981]' : 'focus:border-[#06B6D4]';
  const codeColorClass =
    accent === 'emerald' ? 'text-[#10B981]' : 'text-[#06B6D4]';

  return (
    <div className="bg-[#050505] border border-[#1E212B] rounded-[7px] p-2 space-y-1.5">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук номера або клієнта..."
          autoFocus
          className={`flex-1 min-w-0 bg-[#0E1014] border border-[#1E212B] ${focusBorderClass} rounded-[5px] px-2.5 py-1 text-[11.5px] text-[#F4F4F5] placeholder:text-[#6B7280] focus:outline-none`}
        />
        {hasAttached && onDetach && (
          <button
            type="button"
            onClick={() => {
              onDetach();
              onClose?.();
            }}
            title="Відкріпити замовлення"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] text-[#F87171] bg-[#EF4444]/10 border border-[#EF4444]/30 hover:bg-[#EF4444]/20 shrink-0"
          >
            <Unlink className="w-3 h-3" />
            <span>Відкріпити</span>
          </button>
        )}
      </div>
      <div className="max-h-[120px] overflow-y-auto custom-scrollbar divide-y divide-[#151820]">
        {filtered.length === 0 ? (
          <div className="py-2 text-center text-[11px] text-[#6B7280]">
            Немає збігів
          </div>
        ) : (
          filtered.map((o) => {
            const code = formatOrderCode(o);
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  onSelect({
                    orderId: o.id,
                    orderCode: code,
                    client: o.client,
                    date: o.date,
                    rawTitle: o.rawTitle,
                  });
                  onClose?.();
                }}
                className="w-full flex items-center gap-2 py-1.5 px-1.5 text-left hover:bg-[#151820] rounded-[4px] transition-colors"
              >
                <span
                  className={`font-mono-tabular text-[11px] ${codeColorClass} shrink-0`}
                >
                  {code}
                </span>
                <span className="text-[11.5px] text-[#D4D4D8] truncate flex-1">
                  {o.client || o.rawTitle}
                </span>
                <span className="text-[10.5px] font-mono-tabular text-[#6B7280] shrink-0">
                  {o.date.slice(5)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

import type { ToastMessage } from '../types/orders';

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export function ToastContainer({ toasts }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-2.5 bg-[#151820] border border-[#1E212B] text-[#F4F4F5] text-[12.5px] font-medium px-3.5 py-2 rounded-[8px] shadow-lg"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] shrink-0" />
          <span>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}

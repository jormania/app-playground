import { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

// Global emitter function to trigger a toast from anywhere
export const showToast = (message: string, type: ToastType = 'info', duration = 4000) => {
  const event = new CustomEvent('stoic-toast', {
    detail: { message, type, duration }
  });
  window.dispatchEvent(event);
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const handleEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ message: string; type: ToastType; duration?: number }>;
      const { message, type, duration = 4000 } = customEvent.detail;
      const id = Date.now().toString() + Math.random().toString();
      
      setToasts((prev) => [...prev, { id, message, type, duration }]);

      setTimeout(() => {
        removeToast(id);
      }, duration);
    };

    window.addEventListener('stoic-toast', handleEvent);
    return () => window.removeEventListener('stoic-toast', handleEvent);
  }, [removeToast]);

  return (
    <div className="fixed bottom-0 right-0 z-[9999] flex flex-col gap-2 max-w-md w-full pointer-events-none p-4 safe-bottom">
      {toasts.map((toast) => {
        const bad = toast.type === 'error' || toast.type === 'warning';
        return (
          <div
            key={toast.id}
            className="hb-toast pointer-events-auto animate-in fade-in slide-in-from-bottom-2"
            data-tone={bad ? 'bad' : toast.type === 'success' ? 'good' : undefined}
            role={bad ? 'alert' : 'status'}
          >
            <p>{toast.message}</p>
            <button type="button" className="hb-icon" onClick={() => removeToast(toast.id)} aria-label="Close notification">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

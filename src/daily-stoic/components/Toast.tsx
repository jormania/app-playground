import { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { noticeMs } from '../../shared/notice';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastAction { label: string; run: () => void }

interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
  /** One thing the message offers, usually Undo. */
  action?: ToastAction;
}

// Global emitter function to trigger a toast from anywhere
export const showToast = (message: string, type: ToastType = 'info', duration?: number, action?: ToastAction) => {
  const event = new CustomEvent('stoic-toast', {
    detail: { message, type, duration, action }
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
      const customEvent = e as CustomEvent<{ message: string; type: ToastType; duration?: number; action?: ToastAction }>;
      const { message, type, action } = customEvent.detail;
      const duration = customEvent.detail.duration ?? noticeMs({ undo: action?.run, alarm: type === 'error' || type === 'warning' });
      const id = Date.now().toString() + Math.random().toString();
      
      setToasts((prev) => [...prev, { id, message, type, duration, action }]);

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
            {toast.action && (
              <button type="button" className="hb-toast-do" onClick={() => { toast.action?.run(); removeToast(toast.id); }}>
                {toast.action.label}
              </button>
            )}
            <button type="button" className="hb-icon" onClick={() => removeToast(toast.id)} aria-label="Close notification">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

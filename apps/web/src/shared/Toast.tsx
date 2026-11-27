/**
 * Short messages at the bottom of the screen ("Not saved: ..."), gone after a few seconds.
 * Wrap the app in <ToastProvider>; any component can then call useToast().show(text).
 */
import { CircleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import styles from './Toast.module.css';

interface ToastApi {
  show(text: string): void;
}

// A "context" passes a value down to every component inside the provider, without props.
const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const SHOW_MS = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (text: string) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, text }]);
      setTimeout(() => dismiss(id), SHOW_MS);
    },
    [dismiss],
  );

  // useMemo keeps the same object between renders, so components using it do not redraw.
  const toastApi = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={toastApi}>
      {children}
      <div className={styles.area} role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={styles.toast}>
            <CircleAlert size={18} aria-hidden />
            <span>{toast.text}</span>
            <button
              className={styles.close}
              onClick={() => dismiss(toast.id)}
              aria-label="Close message"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

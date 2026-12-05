import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, Info, AlertTriangle, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: string;
  message: string;
  type?: 'success' | 'info' | 'warning' | 'error';
  durationMs?: number;
}

interface ToastContextType {
  showToast: (
    message: string,
    type?: 'success' | 'info' | 'warning' | 'error',
    durationMs?: number
  ) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (
      message: string,
      type: 'success' | 'info' | 'warning' | 'error' = 'success',
      customDurationMs?: number
    ) => {
      const id = `${Date.now()}-${Math.random()}`;
      const durationMs = customDurationMs ?? (type === 'error' ? 7000 : 4000);
      setToasts(prev => [...prev, { id, message, type, durationMs }]);

      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, durationMs);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Bottom-right corner toast container */}
      <div
        id="toast-notification-root"
        className="fixed bottom-6 right-6 z-[1500] flex flex-col gap-2.5 max-w-sm pointer-events-none"
      >
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-2xl border text-xs backdrop-blur-md animate-in slide-in-from-bottom-3 fade-in duration-300 transition-all ${
              toast.type === 'error'
                ? 'bg-rose-950/95 text-rose-50 border-rose-500/80 shadow-rose-950/50'
                : toast.type === 'warning'
                ? 'bg-amber-950/95 text-amber-50 border-amber-500/70 shadow-amber-950/50'
                : toast.type === 'info'
                ? 'bg-slate-900/95 text-sky-100 border-sky-500/70 shadow-sky-950/50'
                : 'bg-slate-900/95 text-emerald-100 border-emerald-500/80 shadow-emerald-950/50'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400" />
              ) : toast.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              ) : toast.type === 'info' ? (
                <Info className="w-4 h-4 text-sky-400" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div className="flex-1 pr-1">
              <p className="font-semibold text-white leading-snug">{toast.message}</p>
              <div className="h-0.5 w-full bg-white/20 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full origin-left ${
                    toast.type === 'error'
                      ? 'bg-rose-400'
                      : toast.type === 'warning'
                      ? 'bg-amber-400'
                      : toast.type === 'info'
                      ? 'bg-sky-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{
                    animation: `toastBar ${toast.durationMs ?? (toast.type === 'error' ? 7000 : 4000)}ms linear forwards`,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes toastBar {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (
        msg: string,
        type: 'success' | 'info' | 'warning' | 'error' = 'info',
        _durationMs?: number
      ) => {
        console.log(`[Toast:${type}]`, msg);
      },
    };
  }
  return context;
};

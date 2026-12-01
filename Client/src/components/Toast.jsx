import { useCallback, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ToastContext } from "./toastContext";

/**
 * Toast notifications.
 *
 * Replaces the 25 `alert()` calls scattered through the pages. Native alerts
 * block the thread, cannot be styled, and are the single most "unfinished"
 * looking detail in a product demo.
 */

let nextId = 0;

const TONES = {
  success: { icon: CheckCircle2, className: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  error: { icon: AlertTriangle, className: "border-red-200 bg-red-50 text-red-900" },
  info: { icon: Info, className: "border-blue-200 bg-blue-50 text-blue-900" },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message, tone = "info", duration = 4000) => {
      const id = ++nextId;
      setToasts((current) => [...current, { id, message, tone }]);
      if (duration > 0) setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2">
        {toasts.map(({ id, message, tone }) => {
          const { icon: Icon, className } = TONES[tone] || TONES.info;
          return (
            <div
              key={id}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg",
                "animate-[slideInRight_0.25s_ease-out]",
                className
              )}
              role="status"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1 leading-snug">{message}</p>
              <button
                onClick={() => dismiss(id)}
                className="shrink-0 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

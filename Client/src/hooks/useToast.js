import { useContext, useCallback, useEffect, useState } from "react";
import { ToastContext } from "@/components/toastContext";

/**
 * Toast + async-data hooks.
 *
 * Kept out of Toast.jsx so that file only exports components — otherwise React
 * Fast Refresh falls back to full reloads on every edit.
 */
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");

  const { toast, dismiss } = context;
  return {
    toast,
    dismiss,
    success: (message) => toast(message, "success"),
    error: (message) => toast(message, "error"),
    info: (message) => toast(message, "info"),
  };
}

/** Load data with standard loading/error/retry state. */
export function useAsyncData(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      setState({ data, loading: false, error: null });
    } catch (err) {
      setState({ data: null, loading: false, error: err.friendlyMessage || err.message });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  return { ...state, reload: run };
}

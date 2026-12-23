"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  success: () => {},
  error: () => {},
  info: () => {},
});

let nextToastId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type: ToastType, message: string) => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  const api = useMemo<ToastContextValue>(
    () => ({
      success: (msg) => push("success", msg),
      error: (msg) => push("error", msg),
      info: (msg) => push("info", msg),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Floating Toast Stack (above mobile bottom dock on phone, bottom-right on desktop) */}
      <div
        aria-live="polite"
        className="fixed bottom-24 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-[60] flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const isError = item.type === "error";
          const isSuccess = item.type === "success";
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl shadow-xl border-2 backdrop-blur-md transition-all ${
                isError
                  ? "bg-rose-50/95 dark:bg-[#2B1D22]/95 border-[#FF5A5F] text-rose-950 dark:text-rose-100"
                  : isSuccess
                  ? "bg-white/95 dark:bg-[#262B3D]/95 border-amber-400 text-stone-900 dark:text-stone-100"
                  : "bg-white/95 dark:bg-[#262B3D]/95 border-stone-300 dark:border-[#3A415A] text-stone-900 dark:text-stone-100"
              }`}
            >
              {isError ? (
                <AlertCircle className="w-5 h-5 text-[#FF5A5F] shrink-0 mt-0.5" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              )}

              <p className="text-xs sm:text-sm font-bold leading-snug flex-1">
                {item.message}
              </p>

              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Tutup notifikasi"
                className="p-0.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

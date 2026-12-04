import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";
import { MOTION_DURATION, MOTION_EASE, q } from "../motion/motion.config";

export type ToastKind = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  kind: ToastKind;
}

interface ToastContextValue {
  notify: (title: string, kind?: ToastKind, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 18, opacity: 0, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: q(MOTION_DURATION.flip),
          ease: MOTION_EASE.springToast,
          clearProps: "transform",
        },
      );
    }, el);
    return () => ctx.revert();
  }, []);

  const iconMap: Record<ToastKind, React.ReactNode> = {
    success: <CheckCircle2 className="w-5 h-5 shrink-0 text-[var(--good)]" />,
    error: <XCircle className="w-5 h-5 shrink-0 text-[var(--bad)]" />,
    warning: <AlertTriangle className="w-5 h-5 shrink-0 text-[var(--warn)]" />,
    info: <Info className="w-5 h-5 shrink-0 text-[var(--info)]" />,
  };

  return (
    <div
      ref={ref}
      role="status"
      className="cm-card pointer-events-auto flex items-start gap-3 px-4 py-3.5 max-w-md w-full shadow-lg"
    >
      <div className="mt-0.5">{iconMap[item.kind]}</div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-[var(--ink)] text-base leading-snug">{item.title}</p>
        {item.description ? (
          <p className="text-sm text-[var(--ink-3)] mt-0.5 leading-snug">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Fechar aviso"
        className="p-1.5 rounded-lg text-[var(--ink-3)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, kind: ToastKind = "info", description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, kind }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="no-print fixed bottom-24 md:bottom-6 right-4 left-4 md:left-auto z-[120] flex flex-col items-end gap-2.5 pointer-events-none"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

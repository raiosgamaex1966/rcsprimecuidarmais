import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { X } from "lucide-react";
import { MOTION_DURATION, MOTION_EASE, q } from "../motion/motion.config";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-xl",
  children,
}: ModalDialogProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !panelRef.current) return;
    const el = panelRef.current;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 20, scale: 0.97, opacity: 0 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: q(MOTION_DURATION.flip),
          ease: MOTION_EASE.springModal,
          clearProps: "transform",
        },
      );
    }, el);
    return () => ctx.revert();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[100] flex items-end md:items-center justify-center p-0 md:p-6 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`cm-card w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-t-3xl md:rounded-3xl overflow-hidden shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 px-5 md:px-6 pt-5 pb-4 border-b border-[var(--line)] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-xl md:text-2xl text-[var(--ink)] leading-tight">
              {title}
            </h2>
            {subtitle ? (
              <p className="text-sm md:text-base text-[var(--ink-3)] mt-1">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink-2)] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 md:p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

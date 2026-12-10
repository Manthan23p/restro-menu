"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Bottom sheet on phones, centred dialog on larger screens. Inherits the active menu theme. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  dismissible?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Callers pass a new onClose on every render (every keystroke). Keep the latest values in a ref so the focus
  // effect runs only when the sheet opens or closes; otherwise it would pull focus out of the field being typed in.
  const latest = useRef({ onClose, dismissible });
  useEffect(() => {
    latest.current = { onClose, dismissible };
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && latest.current.dismissible) latest.current.onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.activeElement as HTMLElement | null;
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => dismissible && onClose()}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            className="menu-page relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[calc(var(--m-radius)+10px)] text-m-text outline-none sm:rounded-[calc(var(--m-radius)+6px)]"
          >
            <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-m-border sm:hidden" aria-hidden />
            <div className="flex items-center justify-between gap-3 border-b border-m-border px-5 py-3.5">
              <h2 className="menu-heading text-lg">{title}</h2>
              {dismissible && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex size-9 items-center justify-center rounded-full text-m-muted transition hover:bg-m-accent-soft hover:text-m-text"
                  aria-label="Close"
                >
                  <X className="size-5" />
                </button>
              )}
            </div>
            <div className="thin-scrollbar flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
            {footer && <div className="border-t border-m-border bg-m-page px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

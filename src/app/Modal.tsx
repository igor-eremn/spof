import { useEffect, useRef, type ReactNode } from "react";

/** A blocking dialog. Without onCancel, Escape can't close it. */
export function Modal(p: { label: string; className?: string; onCancel?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={p.label}
      className={p.className}
      onCancel={(e) => {
        e.preventDefault();
        p.onCancel?.();
      }}
      // Browsers let a second Escape through, so open it again.
      onClose={(e) => e.currentTarget.isConnected && e.currentTarget.showModal()}
    >
      {p.children}
    </dialog>
  );
}

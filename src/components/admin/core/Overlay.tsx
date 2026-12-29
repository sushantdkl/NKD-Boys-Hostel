"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
};

function Overlay({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width,
  drawer,
}: Props & { drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    dialog.showModal();
    dialog
      .querySelector<HTMLElement>("[autofocus],input:not([type=hidden]):not([type=file]):not([disabled])")
      ?.focus({ preventScroll: true });
    return () => dialog.close();
  }, [open]);
  if (!open) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          onClose();
      }}
      className={`fixed w-full overflow-hidden bg-surface text-ink shadow-lift open:flex open:flex-col ${width}
      ${drawer ? "inset-y-0 right-0 ml-auto h-dvh max-h-dvh" : "inset-0 m-auto max-h-[94dvh] rounded-panel border border-line"}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div>
          <h2 id={heading} className="text-section font-semibold">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-caption text-muted">{subtitle}</p>}
        </div>
        <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>
      </header>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && (
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
          {footer}
        </footer>
      )}
    </dialog>
  );
}

export function Modal({ width = "max-w-lg", ...props }: Props) {
  return <Overlay width={width} {...props} />;
}
export function Drawer({ width = "max-w-md", ...props }: Props) {
  return <Overlay drawer width={width} {...props} />;
}

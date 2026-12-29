"use client";

import { useEffect, useRef, useState } from "react";

interface ConfirmButtonProps {
  label: string;
  confirmLabel: string;
  cancelLabel?: string;
  message: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

/** Two-step destructive action: first click asks for confirmation, Cancel gets focus. */
export function ConfirmButton({
  label,
  confirmLabel,
  cancelLabel = "Cancel",
  message,
  onConfirm,
  disabled,
  className,
}: ConfirmButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    if (wasConfirming.current && !confirming) {
      triggerRef.current?.focus();
    }
    wasConfirming.current = confirming;
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        ref={triggerRef}
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => setConfirming(true)}
      >
        {label}
      </button>
    );
  }

  return (
    <span
      className="c2-confirm"
      role="group"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setConfirming(false);
        }
      }}
    >
      <span className="c2-confirm-text">{message}</span>
      <button
        type="button"
        className="c2-btn c2-btn--secondary"
        autoFocus
        disabled={busy || disabled}
        onClick={() => setConfirming(false)}
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        className="c2-btn c2-btn--danger"
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setConfirming(false);
          }
        }}
      >
        {confirmLabel}
      </button>
    </span>
  );
}

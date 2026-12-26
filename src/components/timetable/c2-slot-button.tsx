"use client";

import type { ReactElement, ReactNode } from "react";
import { useC2Sheet } from "@/components/timetable/c2-sheet-provider";
import type { Slot } from "@/types/schedule";

interface C2SlotButtonProps {
  slot: Slot;
  className?: string;
  children: ReactNode;
}

/** Timetable row or spotlight button that opens the topic brief. */
export function C2SlotButton({
  slot,
  className,
  children,
}: C2SlotButtonProps): ReactElement {
  const { openSlot } = useC2Sheet();

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={className}
      onClick={() => openSlot(slot)}
    >
      {children}
    </button>
  );
}

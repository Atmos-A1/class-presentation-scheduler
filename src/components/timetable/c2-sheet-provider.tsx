"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { CheckIcon, CloseIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";
import { formatFullDate } from "@/lib/schedule";
import type { Slot } from "@/types/schedule";

const DISMISS_DRAG_PX = 96;

interface C2SheetContextValue {
  openSlot: (slot: Slot) => void;
}

const C2SheetContext = createContext<C2SheetContextValue | null>(null);

/** Opens the topic brief from any timetable row or spotlight. */
export function useC2Sheet(): C2SheetContextValue {
  const context = useContext(C2SheetContext);
  if (!context) {
    throw new Error("useC2Sheet must be used inside C2SheetProvider");
  }
  return context;
}

/** Native modal dialog that renders the topic brief card. */
export function C2SheetProvider({
  children,
}: {
  children: ReactNode;
}): ReactElement {
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const openSlot = useCallback((slot: Slot): void => {
    setDragY(0);
    setSelectedSlot(slot);
  }, []);

  const contextValue = useMemo(() => ({ openSlot }), [openSlot]);

  const closeDialog = useCallback((): void => {
    dialogRef.current?.close();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!selectedSlot || !dialog) {
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    document.documentElement.classList.add("c2-sheet-open");
    return () => {
      document.documentElement.classList.remove("c2-sheet-open");
    };
  }, [selectedSlot]);

  function handleClose(): void {
    setSelectedSlot(null);
    setDragY(0);
    setIsDragging(false);
    dragStartYRef.current = null;
  }

  function handleDialogClick(event: ReactMouseEvent<HTMLDialogElement>): void {
    if (event.target === event.currentTarget) {
      closeDialog();
    }
  }

  function handleDragStart(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!event.isPrimary) {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    dragStartYRef.current = event.clientY;
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDragMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (dragStartYRef.current === null) {
      return;
    }
    setDragY(Math.max(0, event.clientY - dragStartYRef.current));
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLDivElement>): void {
    if (dragStartYRef.current === null) {
      return;
    }
    const distance = Math.max(0, event.clientY - dragStartYRef.current);
    dragStartYRef.current = null;
    setIsDragging(false);
    setDragY(0);
    if (distance > DISMISS_DRAG_PX) {
      closeDialog();
    }
  }

  function handleDragCancel(): void {
    dragStartYRef.current = null;
    setIsDragging(false);
    setDragY(0);
  }

  return (
    <C2SheetContext value={contextValue}>
      {children}
      <dialog
        ref={dialogRef}
        className="c2-dialog"
        aria-labelledby={selectedSlot ? titleId : undefined}
        aria-describedby={selectedSlot ? descriptionId : undefined}
        onClose={handleClose}
        onClick={handleDialogClick}
      >
        {selectedSlot ? (
          <div
            className={`c2-sheet ${isDragging ? "" : "c2-sheet--anim"}`}
            style={
              dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined
            }
          >
            <div
              className="c2-sheet-handle"
              aria-hidden="true"
              onPointerDown={handleDragStart}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragEnd}
              onPointerCancel={handleDragCancel}
            >
              <span className="c2-sheet-grip" />
            </div>

            <div className="c2-sheet-head">
              <div className="c2-sheet-meta">
                <p className="c2-sheet-kicker">{C2_COPY.sheet.kicker}</p>
                <p className="c2-sheet-date">
                  {selectedSlot.date
                    ? formatFullDate(selectedSlot.date)
                    : C2_COPY.home.tbaDateLabel}
                  <span aria-hidden="true" className="c2-sheet-slash">
                    /
                  </span>
                  {selectedSlot.sprintName}
                </p>
                {selectedSlot.completed ? (
                  <span className="c2-sheet-presented">
                    <CheckIcon className="c2-icon" />
                    {C2_COPY.sheet.presented}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={closeDialog}
                aria-label={C2_COPY.sheet.closeLabel}
                className="c2-sheet-close"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="c2-sheet-body">
              <p className="c2-mono-label">{C2_COPY.sheet.presents}</p>
              <p className="c2-sheet-presenter">
                {selectedSlot.presenter.name}
              </p>
              <h2 id={titleId} className="c2-sheet-title">
                {selectedSlot.topic.title}
              </h2>
              <p className="c2-sheet-tag">{selectedSlot.topic.discipline}</p>
              <p id={descriptionId} className="c2-sheet-desc">
                {selectedSlot.topic.description}
              </p>
            </div>

            <p className="c2-sheet-hint c2-sheet-hint--desktop">
              {C2_COPY.sheet.hintDesktop}
            </p>
            <p className="c2-sheet-hint c2-sheet-hint--mobile">
              {C2_COPY.sheet.hintMobile}
            </p>
          </div>
        ) : null}
      </dialog>
    </C2SheetContext>
  );
}

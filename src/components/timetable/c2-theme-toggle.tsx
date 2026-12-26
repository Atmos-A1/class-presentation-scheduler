"use client";

import { useEffect, useRef, type ReactElement } from "react";
import { MoonIcon, SunIcon } from "@/components/icons";
import { C2_COPY } from "@/content/copy";

type Theme = "light" | "dark";

const TRANSITION_MS = 380;

/**
 * Light/dark theme switch. The boot script in the root layout sets data-theme
 * before first paint; CSS picks the visible icon, label, and accessible name
 * for the active theme.
 */
export function C2ThemeToggle(): ReactElement {
  const transitionTimer = useRef<number | null>(null);

  useEffect(() => {
    // The inline boot script runs pre-paint on normal pages; client-rendered
    // error pages skip it, so apply the saved/system theme here as a fallback.
    const root = document.documentElement;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("c2-theme");
    } catch {
      stored = null;
    }
    if (stored === "dark" || stored === "light") {
      root.dataset.theme = stored;
    } else if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      root.dataset.theme = "dark";
    } else {
      root.dataset.theme = "light";
    }
    return () => {
      if (transitionTimer.current !== null) {
        window.clearTimeout(transitionTimer.current);
      }
      document.documentElement.classList.remove("c2-theme-transition");
    };
  }, []);

  function toggleTheme(): void {
    const root = document.documentElement;
    const next: Theme = root.dataset.theme === "dark" ? "light" : "dark";
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion) {
      root.classList.add("c2-theme-transition");
    }
    root.dataset.theme = next;
    try {
      localStorage.setItem("c2-theme", next);
    } catch {
      // Theme still changes for this page view when storage is unavailable.
    }
    if (transitionTimer.current !== null) {
      window.clearTimeout(transitionTimer.current);
    }
    transitionTimer.current = window.setTimeout(() => {
      root.classList.remove("c2-theme-transition");
      transitionTimer.current = null;
    }, TRANSITION_MS);
  }

  return (
    <button
      type="button"
      className="c2-btn c2-theme-toggle"
      onClick={toggleTheme}
    >
      <span aria-hidden="true" className="c2-theme-icon c2-theme-icon--moon">
        <MoonIcon />
      </span>
      <span aria-hidden="true" className="c2-theme-icon c2-theme-icon--sun">
        <SunIcon />
      </span>
      <span aria-hidden="true" className="c2-theme-label c2-theme-label--moon">
        {C2_COPY.site.themeToDark}
      </span>
      <span aria-hidden="true" className="c2-theme-label c2-theme-label--sun">
        {C2_COPY.site.themeToLight}
      </span>
      <span className="c2-visually-hidden c2-theme-aria c2-theme-aria--moon">
        {C2_COPY.site.themeAriaToDark}
      </span>
      <span className="c2-visually-hidden c2-theme-aria c2-theme-aria--sun">
        {C2_COPY.site.themeAriaToLight}
      </span>
    </button>
  );
}

"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const STORAGE_PREFIX = "c2-scroll:";
const SAVE_DELAY_MS = 160;

/** Persists and restores the scroll offset per route in sessionStorage. */
export function C2ScrollRestoration(): null {
  const pathname = usePathname();

  useEffect(() => {
    const routeKey = `${window.location.pathname}${window.location.search}`;
    const key = `${STORAGE_PREFIX}${routeKey}`;
    const previousRestoration = history.scrollRestoration;
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    const write = (): void => {
      try {
        sessionStorage.setItem(key, String(Math.round(window.scrollY)));
      } catch {
        // Storage can be unavailable in private contexts; navigation still works.
      }
    };

    let pendingSave = 0;
    let leaving = false;

    const cancelPendingSave = (): void => {
      if (pendingSave) {
        window.clearTimeout(pendingSave);
        pendingSave = 0;
      }
    };

    const onScroll = (): void => {
      if (leaving) {
        return;
      }
      cancelPendingSave();
      // Debounced so a router scroll reset during exit is not saved as the
      // user's position; link clicks and popstate flush the real offset first.
      pendingSave = window.setTimeout(() => {
        pendingSave = 0;
        if (window.location.pathname + window.location.search === routeKey) {
          write();
        }
      }, SAVE_DELAY_MS);
    };

    const flushBeforeLeaving = (always: boolean): void => {
      cancelPendingSave();
      // A top-0 offset on click usually means the link was scrolled into view
      // or the page reset as it left; keep the last real reading position.
      if (always || window.scrollY > 0) {
        write();
      }
      leaving = true;
    };

    const onClick = (event: MouseEvent): void => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest<HTMLAnchorElement>("a[href]");
      const href = anchor?.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) {
        return;
      }
      const nextPath = href.split(/[?#]/)[0];
      if (nextPath === window.location.pathname) {
        // Same-page hash links (e.g. the footer Current sprint link) do not
        // remount this effect, so scroll directly to the target anchor.
        const hashIndex = href.indexOf("#");
        if (hashIndex !== -1) {
          const target = document.getElementById(href.slice(hashIndex + 1));
          if (target) {
            const scrollToTarget = () => target.scrollIntoView({ block: "start" });
            requestAnimationFrame(scrollToTarget);
            window.setTimeout(scrollToTarget, 120);
            window.setTimeout(scrollToTarget, 300);
          }
        }
        return;
      }
      flushBeforeLeaving(false);
    };

    const onPopState = (): void => {
      flushBeforeLeaving(true);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pagehide", write);

    // A #current-sprint (or any element) hash wins over a saved offset.
    const hashTarget =
      window.location.hash.length > 1
        ? document.getElementById(window.location.hash.slice(1))
        : null;
    if (hashTarget) {
      const scrollToHash = (): void =>
        hashTarget.scrollIntoView({ block: "start" });
      const raf = requestAnimationFrame(scrollToHash);
      const t1 = window.setTimeout(scrollToHash, 120);
      const t2 = window.setTimeout(scrollToHash, 300);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.removeEventListener("scroll", onScroll, { passive: true } as never);
        window.removeEventListener("click", onClick, true);
        window.removeEventListener("popstate", onPopState);
        window.removeEventListener("pagehide", write);
        if ("scrollRestoration" in history) {
          history.scrollRestoration = previousRestoration;
        }
      };
    }

    let saved: number | null = null;
    try {
      const raw = sessionStorage.getItem(key);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          saved = parsed;
        }
      }
    } catch {
      saved = null;
    }

    const timers: number[] = [];
    let restoreFrame = 0;
    let cancelled = false;
    if (saved !== null) {
      const target = saved;
      const restore = (): void => {
        if (!cancelled) {
          window.scrollTo(0, target);
        }
      };
      restoreFrame = requestAnimationFrame(() => {
        restore();
        // Next's router may apply its own scroll reset; re-apply after paint.
        timers.push(window.setTimeout(restore, 80));
        timers.push(window.setTimeout(restore, 180));
      });
    }

    return () => {
      cancelled = true;
      cancelPendingSave();
      if (restoreFrame) {
        cancelAnimationFrame(restoreFrame);
      }
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pagehide", write);
      if ("scrollRestoration" in history) {
        history.scrollRestoration = previousRestoration;
      }
    };
  }, [pathname]);

  return null;
}

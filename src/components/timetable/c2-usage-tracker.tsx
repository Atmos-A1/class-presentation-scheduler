"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { normalizeUsagePath } from "@/lib/usage";

function send(event: Record<string, unknown>): void {
  try {
    void fetch("/api/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never break navigation.
  }
}

function clickLabel(target: EventTarget | null): string {
  const el = target instanceof Element ? target : null;
  if (!el) return "other";
  const explicit = el.closest<HTMLElement>("[data-usage-label]")?.dataset.usageLabel;
  if (explicit) return explicit;
  if (el.closest(".c2-row, .c2-spotlight, .c2-tba-card, .c2-archive-row")) {
    return "slot-open";
  }
  const link = el.closest<HTMLAnchorElement>("a[href]");
  const href = link?.getAttribute("href") ?? "";
  if (href.startsWith("/archive")) return "nav-archive";
  if (href.startsWith("/#current-sprint") || href === "/") return "nav-current";
  if (href.startsWith("/admin")) return "admin";
  const aria = el.closest<HTMLElement>("[aria-label]")?.getAttribute("aria-label") ?? "";
  if (/dark|light|theme/i.test(aria)) return "theme-toggle";
  if (/close/i.test(aria)) return "sheet-close";
  return el.closest("button") ? "button" : "other";
}

/** Anonymous page-view / tap / time-on-page beacon (no identifiers, no cookies). */
export function C2UsageTracker(): null {
  const pathname = usePathname();
  const sentFor = useRef<string>("");

  useEffect(() => {
    const path = normalizeUsagePath(pathname ?? "");
    if (!path) return; // Unknown routes (e.g. 404s) are not counted.
    const startedAt = Date.now();
    let timedSent = false;

    if (sentFor.current !== path) {
      sentFor.current = path;
      send({ kind: "page_view", path, label: "" });
    }

    const sendTime = (): void => {
      if (timedSent) return;
      const durationMs = Date.now() - startedAt;
      if (durationMs < 500) return;
      timedSent = true;
      send({ kind: "time_on_page", path, label: "", durationMs });
    };

    const onClick = (event: MouseEvent): void => {
      if (event.button !== 0) return;
      send({ kind: "click", path, label: clickLabel(event.target) });
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") sendTime();
    };
    const onPageHide = (): void => sendTime();

    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      sendTime();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [pathname]);

  return null;
}

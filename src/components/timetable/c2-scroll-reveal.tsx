"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Reveals [data-c2-reveal] blocks once when they scroll into view, staggering
 * items that enter together. CSS only hides elements while JS is ready, so
 * no-JS and reduced-motion visitors see everything immediately.
 */
export function C2ScrollReveal(): null {
  const pathname = usePathname();

  useEffect(() => {
    let observer: IntersectionObserver | null = null;
    let cancelled = false;

    const start = (): void => {
      if (cancelled) return;
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-c2-reveal]:not(.is-revealed)",
        ),
      );
      if (nodes.length === 0) {
        return;
      }

      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion || !("IntersectionObserver" in window)) {
        nodes.forEach((node) => node.classList.add("is-revealed"));
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          const entering = entries
            .filter((entry) => entry.isIntersecting)
            .sort(
              (a, b) =>
                a.boundingClientRect.top - b.boundingClientRect.top ||
                a.boundingClientRect.left - b.boundingClientRect.left,
            );
          if (entering.length === 0) {
            return;
          }
          let order = 0;
          for (const entry of entering) {
            const element = entry.target as HTMLElement;
            observer?.unobserve(element);
            if (element.classList.contains("is-revealed")) {
              continue;
            }
            element.style.transitionDelay = `${Math.min(order, 5) * 55}ms`;
            element.classList.add("is-revealed");
            order += 1;
          }
        },
        { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
      );

      nodes.forEach((node) => observer?.observe(node));
    };

    // On the initial load, streamed SSR nodes can enter the viewport before
    // React hydrates them; observing that early makes the reveal class/style
    // mutations look like hydration mismatches. Wait for window load (after
    // initial hydration); later client navigations start immediately.
    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", start);
      observer?.disconnect();
    };
  }, [pathname]);

  return null;
}

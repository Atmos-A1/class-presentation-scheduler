import Link from "next/link";
import type { ReactElement, ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";
import { C2ThemeToggle } from "@/components/timetable/c2-theme-toggle";
import { C2_COPY } from "@/content/copy";

interface C2ActionLinkProps {
  href: string;
  children: ReactNode;
  tone?: "outline" | "solid";
  icon?: ReactNode;
  iconFirst?: boolean;
  className?: string;
}

/** Bordered link button with a 44px minimum target and inverted hover state. */
export function C2ActionLink({
  href,
  children,
  tone = "outline",
  icon,
  iconFirst = false,
  className,
}: C2ActionLinkProps): ReactElement {
  return (
    <Link
      href={href}
      className={[
        "c2-btn",
        tone === "solid" ? "c2-btn--solid" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {iconFirst ? icon : null}
      <span>{children}</span>
      {iconFirst ? null : icon}
    </Link>
  );
}

/** Masthead: ink strip, course title, tagline, theme switch, and nav. */
export function C2Topbar({
  courseTitle,
  nav = "home",
}: {
  courseTitle: string;
  nav?: "home" | "archive";
}): ReactElement {
  return (
    <header>
      <div className="c2-strip">
        <div className="c2-container c2-strip-inner">
          <p className="c2-strip-left">
            <span aria-hidden="true" className="c2-strip-dot" />
            <span className="c2-strip-schedule">
              {C2_COPY.site.scheduleLabel}
            </span>
            <span
              aria-hidden="true"
              className="c2-strip-sep c2-strip-schedule"
            >
              /
            </span>
            <span className="c2-strip-grid">
              {C2_COPY.site.gridLabel}
            </span>
          </p>
        </div>
      </div>
      <div className="c2-container c2-masthead">
        <div className="c2-masthead-title">
          <Link href="/" className="c2-course-link">
            {courseTitle}
          </Link>
          <p className="c2-course-note">{C2_COPY.site.tagline}</p>
        </div>
        <div className="c2-masthead-actions">
          <C2ThemeToggle />
          {nav === "archive" ? (
            <C2ActionLink href="/#current-sprint" icon={<ArrowLeftIcon />} iconFirst>
              {C2_COPY.site.currentLink}
            </C2ActionLink>
          ) : (
            <C2ActionLink href="/archive" icon={<ArrowRightIcon />}>
              {C2_COPY.site.archiveLink}
            </C2ActionLink>
          )}
        </div>
      </div>
    </header>
  );
}

/** Main landmark with the shared page container around page sections. */
export function C2Main({
  id,
  variant = "public",
  children,
}: {
  id: string;
  variant?: "public" | "admin";
  children: ReactNode;
}): ReactElement {
  return (
    <main
      id={id}
      tabIndex={-1}
      className={variant === "admin" ? "c2-main c2-main--admin" : "c2-main"}
      data-c2-main
    >
      <div className="c2-container">{children}</div>
    </main>
  );
}

/** Page frame: per-instance skip link, masthead, main, and footer. */
export function C2Page({
  courseTitle,
  nav = "home",
  idPrefix,
  variant = "public",
  children,
}: {
  courseTitle: string;
  nav?: "home" | "archive";
  /** Unique per route/view so hidden cached routes cannot duplicate IDs. */
  idPrefix: string;
  variant?: "public" | "admin";
  children: ReactNode;
}): ReactElement {
  const mainId = `${idPrefix}-main`;
  return (
    <div className="c2-page">
      <a href={`#${mainId}`} className="c2-skip-link">
        {C2_COPY.site.skipToContent}
      </a>
      <C2Topbar courseTitle={courseTitle} nav={nav} />
      <C2Main id={mainId} variant={variant}>
        {children}
      </C2Main>
      <C2Footer courseTitle={courseTitle} />
    </div>
  );
}

/** Footer with course title and index links. */
export function C2Footer({ courseTitle }: { courseTitle: string }): ReactElement {
  return (
    <footer className="c2-footer">
      <div className="c2-container c2-footer-grid">
        <div className="c2-footer-about">
          <p className="c2-footer-course">{courseTitle}</p>
        </div>
        <div className="c2-footer-col">
          <p className="c2-mono-label">{C2_COPY.site.indexLabel}</p>
          <Link href="/#current-sprint" className="c2-footer-link">
            {C2_COPY.site.currentLink}
          </Link>
          <Link href="/archive" className="c2-footer-link">
            {C2_COPY.site.archiveLink}
          </Link>
        </div>
      </div>
    </footer>
  );
}

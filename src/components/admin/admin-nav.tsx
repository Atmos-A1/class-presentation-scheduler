"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/actions/auth";
import { C2_COPY } from "@/content/copy";

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label={C2_COPY.admin.navAria} className="c2-admin-nav">
      {C2_COPY.admin.sections.map((section) => {
        const active =
          section.href === "/admin"
            ? pathname === "/admin"
            : pathname === section.href ||
              pathname.startsWith(`${section.href}/`);
        return (
          <Link
            key={section.href}
            href={section.href}
            className="c2-admin-nav-link"
            aria-current={active ? "page" : undefined}
          >
            {section.label}
          </Link>
        );
      })}
      <span aria-hidden="true" className="c2-admin-nav-spacer" />
      <form action={logout}>
        <button type="submit" className="c2-btn c2-btn--ghost">
          {C2_COPY.admin.logoutLabel}
        </button>
      </form>
    </nav>
  );
}

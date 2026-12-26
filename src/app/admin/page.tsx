import Link from "next/link";
import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { C2_COPY } from "@/content/copy";

export default function AdminDashboardPage() {
  return (
    <C2Page courseTitle="Admin Dashboard" idPrefix="admin-home" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Admin Dashboard</h1>
      </div>
      <div className="c2-form-screen">
        <AdminNav />
        <p className="c2-muted-text">{C2_COPY.admin.dashboardStartNote}</p>
        <nav aria-label={C2_COPY.admin.dashboardWorkflowAria} className="c2-admin-metrics">
          {C2_COPY.admin.sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="c2-metric-card"
            >
              <span className="c2-form-label">{section.label}</span>
              <span className="c2-metric-note">{section.note}</span>
            </Link>
          ))}
        </nav>
      </div>
    </C2Page>
  );
}

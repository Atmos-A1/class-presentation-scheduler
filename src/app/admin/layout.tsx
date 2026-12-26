import type { Metadata } from "next";

// Admin routes render their own C2Page chrome; this layout only wraps children.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

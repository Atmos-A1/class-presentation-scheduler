import type { Metadata, Viewport } from "next";
import { Anton, Archivo, IBM_Plex_Mono } from "next/font/google";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { C2ScrollRestoration } from "@/components/timetable/c2-scroll-restoration";
import { C2ScrollReveal } from "@/components/timetable/c2-scroll-reveal";
import { C2SheetProvider } from "@/components/timetable/c2-sheet-provider";
import { C2UsageTracker } from "@/components/timetable/c2-usage-tracker";
import { C2_COPY } from "@/content/copy";
import { buildPublicSchedule } from "@/lib/public-schedule";
import "./globals.css";
import "./timetable.css";

const anton = Anton({
  variable: "--font-c2-display",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

const archivo = Archivo({
  variable: "--font-c2-sans",
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-c2-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const bootScript = `(function(){try{var k="c2-theme";var s=localStorage.getItem(k);var t=(s==="dark"||s==="light")?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t;if(!window.matchMedia||!window.matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.classList.add("c2-reveal-ready");}}catch(e){document.documentElement.dataset.theme="light";}})();`;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f1ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1014" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const schedule = await buildPublicSchedule();
  const courseTitle = schedule.courseTitle;
  return {
    title: {
      default: courseTitle,
      template: `%s · ${courseTitle}`,
    },
    description: C2_COPY.site.description(courseTitle),
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${anton.variable} ${archivo.variable} ${plexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <div className="c2-root">
          <C2SheetProvider>
            <Suspense fallback={null}>
              <C2ScrollReveal />
            </Suspense>
            <Suspense fallback={null}>
              <C2ScrollRestoration />
            </Suspense>
            <Suspense fallback={null}>
              <C2UsageTracker />
            </Suspense>
            {children}
          </C2SheetProvider>
        </div>
      </body>
    </html>
  );
}

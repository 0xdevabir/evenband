import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/source-sans-3/index.css";
import "./globals.css";
import type { Metadata } from "next";

// The security policy uses a new nonce for every request, so pages cannot be prerendered.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "EvenBand: draft EU gender pay gap reports", template: "%s | EvenBand" },
  description:
    "Turn one payroll CSV into a draft EU gender pay gap report. See which groups of equal work have a gap of 5% or more, record the reasons and price the fix.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-surface focus:p-3">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

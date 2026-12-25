import Link from "next/link";
import { NOT_LEGAL_ADVICE } from "@/rules/notice";

export function SiteFooter() {
  return (
    <footer className="no-print mt-auto border-t border-rule">
      <div className="mx-auto flex max-w-[82rem] flex-col gap-3 px-4 py-6 text-[0.9375rem] text-muted sm:px-6 md:flex-row md:justify-between md:gap-10">
        <p className="max-w-[72ch]">{NOT_LEGAL_ADVICE}</p>
        <nav aria-label="About" className="flex shrink-0 flex-wrap gap-x-5 gap-y-1">
          <Link href="/check">Scope check</Link>
          <Link href="/method">Method and sources</Link>
          <Link href="/security">Your data</Link>
        </nav>
      </div>
    </footer>
  );
}

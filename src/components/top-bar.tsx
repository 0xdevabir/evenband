import Link from "next/link";
import { signOutAction } from "@/app/(auth)/actions";
import type { User } from "@/server/auth";
import { Logo } from "./logo";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="head flex items-center gap-2.5 text-lg text-ink no-underline">
      <Logo />
      EvenBand
    </Link>
  );
}

export function TopBar({ user }: { user: User | null }) {
  return (
    <header className="no-print border-b border-rule bg-surface">
      <div className="mx-auto flex min-h-15 max-w-[82rem] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
        <Brand href={user ? "/companies" : "/"} />
        {user ? (
          <nav aria-label="Account" className="flex items-center gap-5">
            <Link href="/companies">Companies</Link>
            <form action={signOutAction}>
              <button className="link-btn">{user.isDemo ? "Leave sample" : "Sign out"}</button>
            </form>
          </nav>
        ) : (
          <nav aria-label="Site" className="flex items-center gap-5">
            <Link href="/check" className="max-sm:hidden">Scope check</Link>
            <Link href="/method" className="max-sm:hidden">Method</Link>
            <Link href="/signin">Sign in</Link>
          </nav>
        )}
      </div>
    </header>
  );
}

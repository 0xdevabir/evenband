import { SiteFooter } from "@/components/site-footer";
import { TopBar } from "@/components/top-bar";
import { currentUser } from "@/server/session";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar user={await currentUser()} />
      <main id="main" className="mx-auto w-full max-w-[82rem] px-4 py-10 sm:px-6 sm:py-14">{children}</main>
      <SiteFooter />
    </>
  );
}

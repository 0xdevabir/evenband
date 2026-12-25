import { SiteFooter } from "@/components/site-footer";
import { TopBar } from "@/components/top-bar";
import { currentUser } from "@/server/session";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar user={await currentUser()} />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}

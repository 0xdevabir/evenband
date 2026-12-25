import { SiteFooter } from "@/components/site-footer";
import { TopBar } from "@/components/top-bar";
import { requireUser } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <TopBar user={user} />
      {children}
      <SiteFooter />
    </>
  );
}

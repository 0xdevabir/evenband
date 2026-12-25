import { SiteFooter } from "@/components/site-footer";
import { TopBar } from "@/components/top-bar";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar user={null} />
      <main id="main" className="mx-auto w-full max-w-md px-4 py-12 sm:py-16">{children}</main>
      <SiteFooter />
    </>
  );
}

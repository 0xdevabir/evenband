import { Logo } from "@/components/logo";
import { NOT_LEGAL_ADVICE } from "@/rules/notice";
import { demoEnabled } from "@/server/env";

export default function Home() {
  return (
    <main id="main" className="mx-auto max-w-[68ch] px-4 py-16">
      <Logo size={48} />
      <h1 className="mt-6">EvenBand</h1>
      <p className="mt-4 text-lg">
        Turn a payroll file into a draft EU gender pay gap report.
      </p>
      {demoEnabled() && (
        <form action="/api/demo" method="post" className="mt-6">
          <button className="btn btn-main">Open the sample company</button>
        </form>
      )}
      <p className="mt-8 text-muted">{NOT_LEGAL_ADVICE}</p>
    </main>
  );
}

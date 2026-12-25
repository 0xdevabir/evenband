import Link from "next/link";
import type { ReactNode } from "react";
import type { Company, Dataset } from "@/server/companies";
import { workflowSteps, type StepKey } from "@/server/workflow";

/** Left rail with the five workflow steps. On phones it becomes a bar at the top. */
export function CompanyShell({
  company,
  dataset,
  current,
  children,
}: {
  company: Company;
  dataset: Dataset | null;
  current: StepKey | "overview" | "requests" | "settings" | null;
  children: ReactNode;
}) {
  const root = `/c/${company.id}`;
  const links = [
    { key: "overview", label: "Overview", href: root },
    { key: "requests", label: "Information requests", href: `${root}/requests` },
    { key: "settings", label: "Settings", href: `${root}/settings` },
  ] as const;
  return (
    <div className="mx-auto w-full max-w-[82rem] px-4 sm:px-6 print:px-0 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
      <div className="no-print border-rule pt-5 max-lg:border-b max-lg:pb-3 lg:border-r lg:pb-12 lg:pt-10">
        <p className="head text-[1.05rem] leading-snug">
          <Link href={root} className="text-ink no-underline hover:underline">{company.name}</Link>
        </p>
        {dataset && (
          <p className="hint mt-0.5">
            {dataset.label}
            {dataset.isSample && <span className="ml-2 border border-ink px-1 text-ink">Sample data</span>}
          </p>
        )}
        <nav aria-label="Report steps" className="mt-4 lg:mt-7">
          <ol className="flex gap-1 lg:flex-col lg:gap-0 lg:pr-6">
            {workflowSteps(company, dataset).map((step) => {
              const active = step.key === current;
              const body = (
                <>
                  <span className="block font-semibold">{step.label}</span>
                  <span className={`block text-sm leading-snug max-sm:sr-only ${active ? "" : "text-muted"}`}>{step.state}</span>
                </>
              );
              const box = `block h-full border-ink px-2.5 py-2 text-ink no-underline max-sm:px-1 max-sm:text-center max-sm:text-sm max-lg:border-t-4 lg:border-l-4 lg:py-2.5 lg:pl-4 ${
                active ? "bg-band" : step.done ? "border-primary!" : "border-rule!"
              }`;
              return (
                <li key={step.key} className="relative min-w-0 max-lg:flex-1">
                  {step.href ? (
                    <Link href={step.href} aria-current={active ? "page" : undefined} className={`${box} hover:bg-band`}>{body}</Link>
                  ) : (
                    <span className={box}>{body}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        <nav aria-label="Company" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 lg:mt-7 lg:flex-col lg:gap-y-1.5">
          {links.map((l) => (
            <Link key={l.key} href={l.href} aria-current={current === l.key ? "page" : undefined} className={current === l.key ? "font-semibold text-ink" : ""}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <main id="main" className="min-w-0 py-8 lg:py-10">{children}</main>
    </div>
  );
}

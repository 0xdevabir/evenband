import type { Metadata } from "next";
import { CountryNoteBlock, ReportingLine } from "@/components/scope-notes";
import { countryName } from "@/rules/countries";
import { requireCompany } from "@/server/guard";

export const metadata: Metadata = { title: "Overview" };

export default async function Dashboard({ params }: PageProps<"/c/[companyId]">) {
  const { company } = await requireCompany((await params).companyId);
  return (
    <main id="main" className="mx-auto w-full max-w-[82rem] px-4 py-10 sm:px-6">
      <h1>{company.name}</h1>
      <p className="mt-2 text-muted">{countryName(company.country)}, {company.headcount.toLocaleString("en-GB")} workers</p>
      <section className="mt-8 max-w-[68ch]">
        <h2>When a report may be due</h2>
        <div className="mt-3"><ReportingLine headcount={company.headcount} /></div>
        <div className="mt-6"><CountryNoteBlock country={company.country} /></div>
      </section>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, plural } from "@/components/format";
import { SheetFoot, SheetHead } from "@/components/report-sheet";
import { CompanyShell } from "@/components/shell";
import { localToday } from "@/engine/dates";
import { listDatasets } from "@/server/companies";
import { requireCompany } from "@/server/guard";
import { NoticeContact } from "./contact";

export const metadata: Metadata = { title: "Yearly notice to workers" };

export default async function NoticePage({ params }: PageProps<"/c/[companyId]/requests/notice">) {
  const { company } = await requireCompany((await params).companyId);
  const dataset = listDatasets(company.id)[0] ?? null;
  const { value, unit } = company.settings.infoReply;

  return (
    <CompanyShell company={company} dataset={dataset} current="requests">
      <p className="no-print mb-6"><Link href={`/c/${company.id}/requests`}>All requests</Link></p>
      <NoticeContact foot={<SheetFoot />}>
        <SheetHead
          title="Your right to know about pay"
          sample={dataset?.isSample ?? false}
          lines={<><p className="head text-lg">{company.name}</p><p className="mt-1">To everyone who works here. {formatDate(localToday())}.</p></>}
        />
        <div className="measure mt-6 space-y-4">
          <p>Once a year we remind you that you have the right to information about pay (Article 7 of Directive (EU) 2023/970).</p>
          <h2>What you can ask for</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Your own pay level.</li>
            <li>The average pay levels of women and of men who do the same work as you or work of equal value.</li>
            <li>An explanation, if the figures look incomplete or wrong to you.</li>
          </ul>
          <h2>How it works</h2>
          <p>
            You get a reply in writing within {plural(value, unit === "months" ? "month" : "day")} of your request. You can ask yourself, through your workers&apos; representatives or
            through an equality body. Tell us if you need the reply in another format, for example large print or a file a screen reader can read.
          </p>
          <p>You are free to tell others what you earn (Article 7(5)).</p>
        </div>
      </NoticeContact>
    </CompanyShell>
  );
}

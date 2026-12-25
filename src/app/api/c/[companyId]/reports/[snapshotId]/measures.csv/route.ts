import { reportCsv } from "@/report/snapshot";
import { audit } from "@/server/audit";
import { ownedCompany } from "@/server/companies";
import { ownedSnapshot } from "@/server/reports";
import { currentUser } from "@/server/session";

const plain = (status: number, text: string) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export async function GET(_: Request, { params }: RouteContext<"/api/c/[companyId]/reports/[snapshotId]/measures.csv">) {
  const user = await currentUser();
  if (!user) return plain(401, "Sign in to download this file.");
  const { companyId, snapshotId } = await params;
  const company = ownedCompany(user.id, companyId);
  const snapshot = company && ownedSnapshot(company, snapshotId);
  if (!snapshot) return plain(404, "This report does not exist.");
  audit(company.id, user.id, "export", "Measures downloaded as CSV");
  return new Response(reportCsv(snapshot.payload), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="evenband-measures-${snapshot.payload.madeOn}.csv"`,
      "cache-control": "no-store",
    },
  });
}

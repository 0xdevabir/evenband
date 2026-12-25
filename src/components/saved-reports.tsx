import Link from "next/link";
import { addMonths, localToday } from "@/engine/dates";
import type { Snapshot } from "@/server/reports";
import { formatDate } from "./format";

export function SavedReports({ companyId, snapshots, remedyMonths }: { companyId: string; snapshots: Snapshot[]; remedyMonths: number }) {
  if (snapshots.length === 0) return <p className="mt-3 text-muted">None yet.</p>;
  return (
    <div className="scroll-x mt-3">
      <table className="ledger">
        <thead><tr><th>Report</th><th>Saved on</th><th>Confirmed by</th><th>Submitted on</th><th>Remedy gaps by</th></tr></thead>
        <tbody>
          {snapshots.map((s) => (
            <tr key={s.id}>
              <td className="font-semibold"><Link href={`/c/${companyId}/reports/${s.id}`}>{s.title}</Link></td>
              <td>{formatDate(localToday(new Date(s.createdAt)))}</td>
              <td>{s.confirmedBy ?? "Not confirmed"}</td>
              <td>{s.submittedOn ? formatDate(s.submittedOn) : "Not recorded"}</td>
              <td>{s.submittedOn ? formatDate(addMonths(s.submittedOn, remedyMonths)) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

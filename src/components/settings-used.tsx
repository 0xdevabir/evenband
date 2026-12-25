import { STATUS_LABEL, type SettingLine } from "@/rules/describe";

/** The choices behind a set of figures, each with where it comes from. */
export function SettingsUsed({ lines }: { lines: SettingLine[] }) {
  return (
    <div className="scroll-x">
      <table className="ledger">
        <thead><tr><th>Setting</th><th>Value</th><th>Where it comes from</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}><td>{l.label}</td><td className="font-semibold">{l.value}</td><td className="text-muted">{STATUS_LABEL[l.status]}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

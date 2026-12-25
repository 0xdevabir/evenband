import { requestState } from "@/engine/requests";

const LABEL = { open: "Open", due_soon: "Due within 14 days", overdue: "Overdue", answered: "Answered" } as const;

/** Words carry the state, colour only supports it. */
export function RequestState({ dueOn, answeredOn, today }: { dueOn: string; answeredOn: string | null; today: string }) {
  const state = requestState(dueOn, answeredOn, today);
  return <span className={state === "overdue" ? "font-semibold text-flag" : state === "due_soon" ? "font-semibold" : ""}>{LABEL[state]}</span>;
}

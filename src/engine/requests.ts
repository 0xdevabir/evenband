import type { Settings } from "../rules/settings.ts";
import { addDays, addMonths } from "./dates.ts";

export const DUE_SOON_DAYS = 14;

/** Article 7(4) counts from the day of the request. National law may use days instead of months. */
export const replyDueOn = (receivedOn: string, reply: Settings["infoReply"]) =>
  reply.unit === "months" ? addMonths(receivedOn, reply.value) : addDays(receivedOn, reply.value);

export type RequestState = "open" | "due_soon" | "overdue" | "answered";

/** A reply on the due date itself is still in time. */
export function requestState(dueOn: string, answeredOn: string | null, today: string): RequestState {
  if (answeredOn) return "answered";
  if (today > dueOn) return "overdue";
  return addDays(today, DUE_SOON_DAYS) >= dueOn ? "due_soon" : "open";
}

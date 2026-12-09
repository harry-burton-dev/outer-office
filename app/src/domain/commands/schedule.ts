// schedule.markSeen: the user has seen a principal's Schedule Update up to a time,
// so the screen opens on what is new since. It writes only the caller's own seen
// record, scope "schedule:<principal>", and logs nothing.
import { defineCommand, type Tx } from "@trellis/framework";
import { seenId } from "../home";
import { isIsoInstant, requireNow, requireText } from "./shared";

export interface ScheduleMarkSeenInput {
  now: string;
  principal: string;
  /** The newest sync the user was shown. */
  upTo: string;
}

export const scheduleScope = (principal: string): string => `schedule:${principal}`;

export const scheduleMarkSeen = defineCommand("schedule.markSeen", (tx: Tx, input: ScheduleMarkSeenInput) => {
  requireNow(tx, input);
  const principalId = requireText(tx, input.principal, "The principal");
  const principal = tx.get("principals", principalId);
  if (!principal || principal._deleted) tx.fail("That principal no longer exists.");
  if (!isIsoInstant(input.upTo)) tx.fail("The time seen up to is not an ISO date and time in UTC.");
  const scope = scheduleScope(principalId);
  const id = tx.id(...seenId(tx.user, scope));
  const current = tx.get("seen", id);
  if (current && !current._deleted && (current.at ?? "") >= input.upTo) return current.at;
  if (current?._deleted) tx.restore("seen", id);
  tx.put("seen", id, { userId: tx.user, scope, at: input.upTo });
  return input.upTo;
});

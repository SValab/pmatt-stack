import { done, refused } from "../answers.mjs";
import { addDays } from "../days.mjs";
import { may } from "../rights.mjs";
import { saveLoan } from "../store.mjs";

export const extend = ({ store, now, by, loanId, days }) => {
  if (!may(by, "extend")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (before.returnedOn) return refused("already-back");
  if (store.lines.get(before.toolId)?.length) return refused("others-wait");
  const after = { ...before, dueOn: addDays(before.dueOn, days), remindedOn: null };
  saveLoan({ store, now, by, what: "extended", before, after });
  return done(after);
};

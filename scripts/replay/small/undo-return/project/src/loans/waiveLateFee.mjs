import { done, refused } from "../answers.mjs";
import { isClosed } from "../books/closeMonth.mjs";
import { addTakings } from "../books/takings.mjs";
import { may } from "../rights.mjs";
import { saveLoan } from "../store.mjs";

export const waiveLateFee = ({ store, now, by, loanId, reason }) => {
  if (!may(by, "waive-late-fee")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (!before.returnedOn) return refused("not-back");
  if (!before.charge.lateFee) return refused("nothing-to-waive");
  if (!reason?.trim()) return refused("needs-reason");
  if (isClosed(store, before.returnedOn)) return refused("month-closed");
  const after = { ...before, charge: { ...before.charge, lateFee: 0 }, waived: { by: by.id, lateFee: before.charge.lateFee } };
  saveLoan({ store, now, by, what: "late-fee-waived", reason, before, after });
  addTakings({ store, day: before.returnedOn, loans: 0, hire: 0, lateFee: -before.charge.lateFee });
  return done(after);
};

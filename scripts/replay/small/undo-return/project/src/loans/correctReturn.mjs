import { done, refused } from "../answers.mjs";
import { isClosed } from "../books/closeMonth.mjs";
import { addTakings, removeTakings } from "../books/takings.mjs";
import { may } from "../rights.mjs";
import { saveLoan } from "../store.mjs";
import { chargeFor } from "./chargeFor.mjs";

export const correctReturn = ({ store, now, by, loanId, returnedOn }) => {
  if (!may(by, "correct-return")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (!before.returnedOn) return refused("not-back");
  if (returnedOn < before.lentOn) return refused("before-it-went-out");
  if (isClosed(store, before.returnedOn) || isClosed(store, returnedOn)) return refused("month-closed");
  const charge = chargeFor(before, returnedOn);
  const after = { ...before, returnedOn, charge: before.waived ? { ...charge, lateFee: 0 } : charge };
  saveLoan({ store, now, by, what: "return-corrected", before, after });
  removeTakings({ store, day: before.returnedOn, ...before.charge });
  addTakings({ store, day: returnedOn, ...after.charge });
  return done(after);
};

import { done, refused } from "../answers.mjs";
import { may } from "../rights.mjs";
import { openLoanOf, saveLoan } from "../store.mjs";
import { offerToNext } from "../waiting/offerToNext.mjs";
import { withdrawOffer } from "../waiting/withdrawOffer.mjs";

export const swap = ({ store, now, by, loanId, toolId }) => {
  if (!may(by, "swap")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (before.returnedOn) return refused("already-back");
  const tool = store.tools.get(toolId);
  if (!tool) return refused("no-such-tool");
  if (tool.retiredOn) return refused("retired");
  if (openLoanOf(store, toolId)) return refused("already-lent");
  const after = { ...before, toolId, pricePerDay: Math.min(before.pricePerDay, tool.pricePerDay) };
  saveLoan({ store, now, by, what: "swapped", before, after });
  withdrawOffer({ store, toolId });
  offerToNext({ store, now, toolId: before.toolId });
  return done(after);
};

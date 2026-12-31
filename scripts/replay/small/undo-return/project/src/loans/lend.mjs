import { done, refused } from "../answers.mjs";
import { addDays, deskDay } from "../days.mjs";
import { countLoan, hasTooMany } from "../members/limits.mjs";
import { may } from "../rights.mjs";
import { openLoanOf, saveLoan } from "../store.mjs";
import { withdrawOffer } from "../waiting/withdrawOffer.mjs";

export const lend = ({ store, now, by, memberId, toolId, days }) => {
  if (!may(by, "lend")) return refused("not-allowed");
  const [tool, member] = [store.tools.get(toolId), store.members.get(memberId)];
  if (!tool) return refused("no-such-tool");
  if (tool.retiredOn) return refused("retired");
  if (openLoanOf(store, toolId)) return refused("already-lent");
  if (hasTooMany(member)) return refused("too-many-loans");
  const lentOn = deskDay(now);
  const loan = {
    id: `loan-${store.loans.size + 1}`, toolId, memberId,
    pricePerDay: tool.pricePerDay, deposit: tool.deposit,
    lentOn, dueOn: addDays(lentOn, days), remindedOn: null,
    returnedOn: null, charge: null, condition: null, waived: null,
  };
  saveLoan({ store, now, by, what: "lent", before: null, after: loan });
  countLoan(store, memberId, 1);
  withdrawOffer({ store, toolId });
  return done(loan);
};

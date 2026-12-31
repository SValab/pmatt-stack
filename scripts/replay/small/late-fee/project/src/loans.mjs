import { addDays, change, deskDay, done, may, refused } from "./base.mjs";
import { chargeFor } from "./charges.mjs";

export const lend = ({ store, now, by, memberId, toolId, days }) => {
  if (!may(by, "lend")) return refused("not-allowed");
  const tool = store.tools.get(toolId);
  if ([...store.loans.values()].some((loan) => loan.toolId === toolId && !loan.returnedOn)) return refused("already-lent");
  const lentOn = deskDay(now);
  const loan = { id: `loan-${store.loans.size + 1}`, toolId, memberId, pricePerDay: tool.pricePerDay, deposit: tool.deposit, lentOn, dueOn: addDays(lentOn, days), returnedOn: null };
  change({ store, now, by, what: "lent", before: null, after: loan });
  return done(loan);
};

export const takeBack = ({ store, now, by, loanId }) => {
  if (!may(by, "take-back")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (before.returnedOn) return refused("already-back");
  const after = { ...before, returnedOn: deskDay(now) };
  change({ store, now, by, what: "taken-back", before, after });
  return done(after);
};

export const owedToday = ({ store, now, by, loanId }) => {
  if (!may(by, "read-loans")) return refused("not-allowed");
  const loan = store.loans.get(loanId);
  if (!loan) return refused("no-such-loan");
  return done(chargeFor(loan.returnedOn ? loan : { ...loan, returnedOn: deskDay(now) }));
};

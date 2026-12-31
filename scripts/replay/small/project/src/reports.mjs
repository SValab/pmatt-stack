import { done, may, refused } from "./base.mjs";
import { chargeFor } from "./charges.mjs";

const backIn = (store, month) => [...store.loans.values()].filter(({ returnedOn }) => returnedOn?.startsWith(month));

export const monthTotals = ({ store, by, month }) => {
  if (!may(by, "read-totals")) return refused("not-allowed");
  const charges = backIn(store, month).map(chargeFor);
  return done({ loans: charges.length, hire: charges.reduce((sum, { hire }) => sum + hire, 0), total: charges.reduce((sum, { total }) => sum + total, 0) });
};

export const bookkeepersFile = ({ store, by, month }) => {
  if (!may(by, "read-totals")) return refused("not-allowed");
  const rows = backIn(store, month).map((loan) => {
    const { hire, total } = chargeFor(loan);
    return [loan.id, loan.toolId, loan.returnedOn, hire, total].join(",");
  });
  return done(["loan,tool,returned_on,hire,total", ...rows].join("\n"));
};

export const memberStatement = ({ store, member }) =>
  [...store.loans.values()]
    .filter(({ memberId }) => memberId === member.id)
    .map((loan) => ({
      loanId: loan.id,
      tool: store.tools.get(loan.toolId).name,
      dueOn: loan.dueOn,
      returnedOn: loan.returnedOn,
      total: loan.returnedOn ? chargeFor(loan).total : null,
    }));

import { done, refused } from "../answers.mjs";
import { may } from "../rights.mjs";

export const bookkeepersFile = ({ store, by, month }) => {
  if (!may(by, "read-books")) return refused("not-allowed");
  const rows = [...store.loans.values()]
    .filter(({ returnedOn }) => returnedOn?.startsWith(month))
    .map(({ id, toolId, returnedOn, charge }) => [id, toolId, returnedOn, charge.hire, charge.lateFee].join(","));
  return done(["loan,tool,returned_on,hire,late_fee", ...rows].join("\n"));
};

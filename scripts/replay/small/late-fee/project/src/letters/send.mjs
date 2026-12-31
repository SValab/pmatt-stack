import { chargeFor } from "../charges.mjs";
import { returnedLetter } from "./returned.mjs";

export const letterForLoan = ({ store, loanId }) => {
  const loan = store.loans.get(loanId);
  return returnedLetter({
    memberName: store.people.get(loan.memberId).name,
    toolName: store.tools.get(loan.toolId).name,
    returnedOn: loan.returnedOn,
    charge: chargeFor(loan),
  });
};

// The settings page shows this letter to a manager before any member gets one.
export const sampleLetter = () =>
  returnedLetter({ memberName: "Sample Member", toolName: "ladder", returnedOn: "2027-03-01", charge: { hire: 12000, total: 12000 } });

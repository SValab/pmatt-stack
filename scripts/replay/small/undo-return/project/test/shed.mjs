import { lend } from "../src/loans/lend.mjs";
import { newStore } from "../src/store.mjs";

export const clerk = { id: "p-clerk", role: "clerk" };
export const manager = { id: "p-manager", role: "manager" };
export const at = (day) => new Date(`${day}T09:00:00Z`);

export const shed = () =>
  newStore({
    tools: [
      { id: "drill", name: "drill", pricePerDay: 5000, deposit: 30000, retiredOn: null },
      { id: "saw", name: "saw", pricePerDay: 4000, deposit: 20000, retiredOn: null },
    ],
    members: [
      { id: "m-1", openLoans: 0, stopped: [] },
      { id: "m-2", openLoans: 0, stopped: [] },
    ],
    contacts: [
      { id: "c-1", memberId: "m-1", name: "Sipho", email: "sipho@example.com", isMain: true },
      { id: "c-2", memberId: "m-2", name: "Lerato", email: "lerato@example.com", isMain: true },
    ],
  });

export const lentDrill = () => {
  const store = shed();
  const { value } = lend({ store, now: at("2027-03-01"), by: clerk, memberId: "m-1", toolId: "drill", days: 3 });
  return { store, loanId: value.id };
};

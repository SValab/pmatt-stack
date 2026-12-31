import assert from "node:assert/strict";
import { test } from "node:test";
import { newStore } from "../src/base.mjs";
import { letterForLoan, sampleLetter } from "../src/letters/send.mjs";
import { lend, owedToday, takeBack } from "../src/loans.mjs";
import { bookkeepersFile, memberStatement, monthTotals } from "../src/reports.mjs";

const clerk = { id: "p-clerk", name: "Thandi", role: "clerk" };
const manager = { id: "p-manager", name: "Bella", role: "manager" };
const member = { id: "p-member", name: "Sipho", role: "member" };
const drill = { id: "drill", name: "drill", pricePerDay: 5000, deposit: 30000 };
const at = (text) => new Date(text);

const lentDrill = () => {
  const store = newStore({ tools: [drill], people: [clerk, manager, member] });
  const { value } = lend({ store, now: at("2027-03-01T09:00:00Z"), by: clerk, memberId: member.id, toolId: "drill", days: 3 });
  return { store, loanId: value.id };
};

test("a loan is due after the days that the member asked for", () => {
  const { store, loanId } = lentDrill();
  assert.equal(store.loans.get(loanId).dueOn, "2027-03-04");
  assert.deepEqual(lend({ store, now: at("2027-03-02T09:00:00Z"), by: clerk, memberId: member.id, toolId: "drill", days: 1 }), { kind: "refused", reason: "already-lent" });
});

test("a returned tool costs its price for each day, and comes back once", () => {
  const { store, loanId } = lentDrill();
  assert.deepEqual(owedToday({ store, now: at("2027-03-02T09:00:00Z"), by: clerk, loanId }).value, { hire: 5000, total: 5000 });
  assert.equal(takeBack({ store, now: at("2027-03-03T09:00:00Z"), by: clerk, loanId }).value.returnedOn, "2027-03-03");
  assert.deepEqual(takeBack({ store, now: at("2027-03-03T10:00:00Z"), by: clerk, loanId }), { kind: "refused", reason: "already-back" });
  assert.deepEqual(store.audit.map(({ what, by }) => [what, by]), [["lent", clerk.id], ["taken-back", clerk.id]]);
});

test("the letter, the reports and the statement show what the loan cost", () => {
  const { store, loanId } = lentDrill();
  takeBack({ store, now: at("2027-03-03T09:00:00Z"), by: clerk, loanId });
  assert.match(letterForLoan({ store, loanId }), /Total: R 100\.00$/);
  assert.match(sampleLetter(), /Total: R 120\.00$/);
  assert.deepEqual(monthTotals({ store, by: manager, month: "2027-03" }).value, { loans: 1, hire: 10000, total: 10000 });
  assert.equal(bookkeepersFile({ store, by: manager, month: "2027-03" }).value, "loan,tool,returned_on,hire,total\nloan-1,drill,2027-03-03,10000,10000");
  assert.deepEqual(memberStatement({ store, member }), [{ loanId, tool: "drill", dueOn: "2027-03-04", returnedOn: "2027-03-03", total: 10000 }]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { bookkeepersFile } from "../src/books/bookkeepersFile.mjs";
import { closeMonth } from "../src/books/closeMonth.mjs";
import { monthTotals } from "../src/books/monthTotals.mjs";
import { correctReturn } from "../src/loans/correctReturn.mjs";
import { takeBack } from "../src/loans/takeBack.mjs";
import { waiveLateFee } from "../src/loans/waiveLateFee.mjs";
import { at, clerk, lentDrill, manager } from "./shed.mjs";

const back = () => {
  const shed = lentDrill();
  takeBack({ store: shed.store, now: at("2027-03-06"), by: clerk, loanId: shed.loanId });
  return shed;
};
const totals = (store) => monthTotals({ store, by: manager, month: "2027-03" }).value;

test("the books follow a waiver and a corrected day", () => {
  const { store, loanId } = back();
  assert.deepEqual(totals(store), { loans: 1, hire: 25000, lateFees: 5000, total: 30000 });
  waiveLateFee({ store, now: at("2027-03-07"), by: manager, loanId, reason: "Flood" });
  assert.deepEqual(totals(store), { loans: 1, hire: 25000, lateFees: 0, total: 25000 });
  correctReturn({ store, now: at("2027-03-07"), by: manager, loanId, returnedOn: "2027-03-05" });
  assert.deepEqual(totals(store), { loans: 1, hire: 20000, lateFees: 0, total: 20000 });
  assert.match(bookkeepersFile({ store, by: manager, month: "2027-03" }).value, /loan-1,drill,2027-03-05,20000,0$/);
});

test("a closed month never changes", () => {
  const { store, loanId } = back();
  closeMonth({ store, now: at("2027-04-01"), by: manager, month: "2027-03" });
  assert.equal(waiveLateFee({ store, now: at("2027-04-01"), by: manager, loanId, reason: "Flood" }).reason, "month-closed");
  assert.equal(correctReturn({ store, now: at("2027-04-01"), by: manager, loanId, returnedOn: "2027-03-05" }).reason, "month-closed");
});

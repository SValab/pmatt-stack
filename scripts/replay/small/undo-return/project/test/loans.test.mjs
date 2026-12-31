import assert from "node:assert/strict";
import { test } from "node:test";
import { extend } from "../src/loans/extend.mjs";
import { lend } from "../src/loans/lend.mjs";
import { swap } from "../src/loans/swap.mjs";
import { takeBack } from "../src/loans/takeBack.mjs";
import { retire } from "../src/tools/retire.mjs";
import { at, clerk, lentDrill, manager } from "./shed.mjs";

test("a tool goes out for the days asked for, to one member at a time", () => {
  const { store, loanId } = lentDrill();
  assert.equal(store.loans.get(loanId).dueOn, "2027-03-04");
  assert.equal(lend({ store, now: at("2027-03-01"), by: clerk, memberId: "m-2", toolId: "drill", days: 1 }).reason, "already-lent");
  retire({ store, now: at("2027-03-01"), by: manager, toolId: "saw" });
  assert.equal(lend({ store, now: at("2027-03-01"), by: clerk, memberId: "m-2", toolId: "saw", days: 1 }).reason, "retired");
});

test("a late tool costs its hire and half a day's price for each late day, and comes back once", () => {
  const { store, loanId } = lentDrill();
  assert.deepEqual(takeBack({ store, now: at("2027-03-06"), by: clerk, loanId }).value.charge, { hire: 25000, lateFee: 5000 });
  assert.equal(takeBack({ store, now: at("2027-03-06"), by: clerk, loanId }).reason, "already-back");
  assert.equal(store.members.get("m-1").openLoans, 0);
});

test("a member swaps a tool, and keeps it longer", () => {
  const { store, loanId } = lentDrill();
  assert.equal(swap({ store, now: at("2027-03-02"), by: clerk, loanId, toolId: "saw" }).value.pricePerDay, 4000);
  assert.equal(extend({ store, now: at("2027-03-02"), by: clerk, loanId, days: 2 }).value.dueOn, "2027-03-06");
});

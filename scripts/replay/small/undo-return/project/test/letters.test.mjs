import assert from "node:assert/strict";
import { test } from "node:test";
import { takeBack } from "../src/loans/takeBack.mjs";
import { wishesPage } from "../src/members/wishes.mjs";
import { remindLate } from "../src/reminders/remindLate.mjs";
import { at, clerk, lentDrill } from "./shed.mjs";

test("a letter greets the main contact, and stops when the member turned it off", () => {
  const { store, loanId } = lentDrill();
  store.contacts.unshift({ id: "c-0", memberId: "m-1", name: "", email: "sipho@example.com", isMain: false });
  store.members.set("m-1", { ...store.members.get("m-1"), stopped: ["late"] });
  remindLate({ store, now: at("2027-03-05") });
  assert.equal(store.outbox.length, 0);
  takeBack({ store, now: at("2027-03-05"), by: clerk, loanId });
  assert.match(store.outbox[0].text, /^Dear Sipho,/);
  assert.deepEqual(wishesPage(store.members.get("m-1")).map(({ kind, wanted }) => [kind, wanted]), [["returned", true], ["offer", true], ["late", false]]);
});

test("a member hears once that a tool is late", () => {
  const { store } = lentDrill();
  for (const day of ["2027-03-04", "2027-03-05", "2027-03-06"]) remindLate({ store, now: at(day) });
  assert.deepEqual(store.outbox.map(({ kind, at: sent }) => [kind, sent.slice(0, 10)]), [["late", "2027-03-05"]]);
});

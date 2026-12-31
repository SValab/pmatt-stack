import assert from "node:assert/strict";
import { test } from "node:test";
import { takeBack } from "../src/loans/takeBack.mjs";
import { expireOffers } from "../src/waiting/expireOffers.mjs";
import { joinLine } from "../src/waiting/joinLine.mjs";
import { at, clerk, lentDrill } from "./shed.mjs";

test("the next member in line hears that the tool is back, and loses the offer after three days", () => {
  const { store, loanId } = lentDrill();
  joinLine({ store, memberId: "m-2", toolId: "drill" });
  takeBack({ store, now: at("2027-03-03"), by: clerk, loanId });
  assert.deepEqual(store.lines.get("drill"), [{ memberId: "m-2", offeredOn: "2027-03-03" }]);
  assert.equal(store.outbox.at(-1).email, "lerato@example.com");
  expireOffers({ store, now: at("2027-03-05") });
  assert.equal(store.lines.get("drill").length, 1);
  expireOffers({ store, now: at("2027-03-06") });
  assert.equal(store.lines.get("drill").length, 0);
});

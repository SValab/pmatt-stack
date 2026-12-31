import assert from "node:assert/strict";
import { test } from "node:test";
import { phaseMinutes, readEdges } from "../schedule-replay.mjs";

const schedule = (edges, builds, more = {}) => ({
  edges: readEdges(edges),
  times: Object.fromEntries(Object.entries(builds).map(([ticket, build]) => [ticket, { build }])),
  ...more,
});

test("a chain runs one ticket after the other, whatever the slots", () => {
  const chain = schedule("01: -\n02: 01\n03: 02\n", { "01": 10, "02": 20, "03": 30 }, { overheadMinutes: 5 });
  assert.equal(phaseMinutes(chain, {}, 9), 75);
});

test("a slot limit holds tickets back, and the longest chain goes first", () => {
  const wide = schedule("01:\n02:\n03:\n04: 03\n", { "01": 10, "02": 10, "03": 10, "04": 20 });
  assert.equal(phaseMinutes(wide, {}, 9), 30);
  assert.equal(phaseMinutes(wide, {}, 2), 30);
  assert.equal(phaseMinutes(wide, {}, 1), 50);
});

test("an unbuilt ticket takes the medians, and a built one without a fix time had no fix", () => {
  const times = { "01": { build: 10, fix: 4 }, "02": { build: 30 }, "03": { build: 50, fix: 8 } };
  const minutes = (edges) => phaseMinutes({ edges: readEdges(edges), times }, {}, 1);
  assert.equal(minutes("02:"), 30);
  assert.equal(minutes("04:"), 38);
});

test("a policy changes build and fix times down to its floor", () => {
  const one = { edges: readEdges("01:"), times: { "01": { build: 60, fix: 30 } } };
  assert.equal(phaseMinutes(one, { build: -17, fix: -20, floorMinutes: 20 }, 1), 63);
  assert.equal(phaseMinutes(one, { build: -17 }, 1), 73);
  assert.equal(phaseMinutes(one, { fix: -20, floorMinutes: 45 }, 1), 90);
});

test("a check that holds merges delays the dependants of later batches", () => {
  const twoBatches = schedule("01:\n02:\n03: 02\n", { "01": 60, "02": 10, "03": 10 }, { batches: [["01"], ["02", "03"]], checkMinutes: 30 });
  const minutes = (policy) => phaseMinutes(twoBatches, policy, 9);
  assert.equal(minutes({ startOn: "merged", checkHoldsMerges: true }), 130);
  assert.equal(minutes({ startOn: "built", checkHoldsMerges: true }), 120);
  assert.equal(minutes({ startOn: "merged", checkHoldsMerges: false }), 90);
});

test("batches may be a map from ticket to batch", () => {
  const asMap = schedule("01:\n02:\n", { "01": 10, "02": 10 }, { batches: { "02": 10, "01": 9 }, checkMinutes: 5 });
  assert.equal(phaseMinutes(asMap, { checkHoldsMerges: true }, 2), 20);
});

test("a schedule that cannot end is refused", () => {
  assert.throws(() => phaseMinutes(schedule("01: 02\n02: 01\n", { "01": 1, "02": 1 }), {}, 1), /waits for itself/);
  assert.throws(() => phaseMinutes(schedule("01: 09\n", { "01": 1 }), {}, 1), /09/);
  const blockerInLaterBatch = schedule("01: 02\n02:\n", { "01": 1, "02": 1 }, { batches: [["01"], ["02"]] });
  assert.throws(() => phaseMinutes(blockerInLaterBatch, { checkHoldsMerges: true }, 1), /never start/);
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const scripts = join(import.meta.dirname, "..");
const small = join(scripts, "replay", "small");
const root = mkdtempSync(join(tmpdir(), "small-test-"));
after(() => rmSync(root, { recursive: true, force: true }));

const EDITS = {
  "src/base.mjs": [['"read-totals"],\n  bookkeeper', '"read-totals", "waive-late-fee"],\n  bookkeeper'], ["what, before, after }) =>", "what, reason, before, after }) =>"], ["what, loanId", "what, reason, loanId"]],
  "src/charges.mjs": [
    ["{ daysBetween }", "{ daysBetween, shareOf }"],
    ["({ pricePerDay, lentOn, returnedOn })", "({ pricePerDay, deposit, lentOn, dueOn, returnedOn, hasLateFee, waived })"],
    ["  return { hire, total: hire };", "  const daysLate = Math.max(0, daysBetween(dueOn, returnedOn));\n  const lateFee = hasLateFee && !waived ? Math.min(deposit, shareOf(pricePerDay * daysLate, 50)) : 0;\n  return { hire, lateFee, total: hire + lateFee };"],
  ],
  "src/loans.mjs": [
    ["returnedOn: deskDay(now) };\n  change", "returnedOn: deskDay(now), hasLateFee: true };\n  change"],
    ["{ ...loan, returnedOn: deskDay(now) }", "{ ...loan, returnedOn: deskDay(now), hasLateFee: true }"],
    ["export const owedToday", `export const waiveLateFee = ({ store, now, by, loanId, reason }) => {
  if (!may(by, "waive-late-fee")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (!before.returnedOn || !chargeFor(before).lateFee) return refused("nothing-to-waive");
  if (!reason?.trim()) return refused("needs-reason");
  const after = { ...before, waived: true };
  change({ store, now, by, what: "late-fee-waived", reason, before, after });
  return done(after);
};

export const owedToday`],
  ],
  "src/reports.mjs": [
    ["hire, 0), total:", "hire, 0), lateFees: charges.reduce((sum, { lateFee }) => sum + lateFee, 0), total:"],
    ["{ hire, total } = chargeFor", "{ hire, lateFee, total } = chargeFor"], ["hire, total].join", "hire, lateFee, total].join"], ["hire,total", "hire,late_fee,total"],
    ["      total: loan", "      lateFee: loan.returnedOn ? chargeFor(loan).lateFee : null,\n      waived: Boolean(loan.waived),\n      total: loan"],
  ],
  "src/letters/returned.mjs": [["    `Total", "    `Late fee: ${formatRand(charge.lateFee)}`,\n    `Total"]],
  "src/letters/send.mjs": [["{ hire: 12000, total: 12000 }", "{ hire: 12000, lateFee: 3000, total: 15000 }"]],
  "test/loans.test.mjs": [
    ["value, { hire: 5000, total", "value, { hire: 5000, lateFee: 0, total"], ["R 120", "R 150"], ["hire: 10000, total", "hire: 10000, lateFees: 0, total"], ["hire,total", "hire,late_fee,total"], ["10000,10000", "10000,0,10000"],
    ['"2027-03-03", total', '"2027-03-03", lateFee: 0, waived: false, total'], ['test("a returned', 'test("one more", () => {});\n\ntest("a returned'],
  ],
};

const solve = (name, faults = {}, { from = "late-fee", right = EDITS } = {}) => {
  const folder = join(root, name);
  cpSync(join(small, from, "project"), folder, { recursive: true });
  if (from === "undo-return") {
    copyFileSync(join(scripts, "test", "fixtures", "undo-return.txt"), join(folder, "src/loans/undoReturn.mjs"));
    writeFileSync(join(folder, "src/letters/texts/reopened.mjs"), "export const reopenedLetter = ({ name, tool, dueOn }) => `Dear ${name},\\nYour loan of the ${tool} is open again, until ${dueOn}.`;\n");
  }
  for (const edits of [right, faults]) {
    for (const [path, changes] of Object.entries(edits)) {
      let text = readFileSync(join(folder, path), "utf8").replaceAll("\r\n", "\n");
      for (const [from, to] of changes) {
        assert.ok(text.includes(from), `${path} holds ${from}`);
        text = text.replaceAll(from, () => to);
      }
      writeFileSync(join(folder, path), text);
    }
  }
  return spawnSync(process.execPath, [join(small, from, "checks.mjs"), folder], { encoding: "utf8" }).stdout;
};
const missedIn = (output) => [...output.matchAll(/^MISSED (.+?): /gm)].map(([, name]) => name);

test("the hidden checks pass a right solution", () => {
  assert.equal(solve("right"), "CHECKS 17/17\n");
});

const FAULTS = [
  ["the fee has no upper limit", { "src/charges.mjs": [["Math.min(deposit, shareOf(pricePerDay * daysLate, 50))", "shareOf(pricePerDay * daysLate, 50)"]] }, "the fee stops at the deposit"],
  ["the fee is rounded for each day", { "src/charges.mjs": [["shareOf(pricePerDay * daysLate, 50)", "daysLate * shareOf(pricePerDay, 50)"]] }, "the fee is rounded once over all its days"],
  ["a clerk may waive", { "src/base.mjs": [['clerk: ["lend"', 'clerk: ["waive-late-fee", "lend"']] }, "only a manager waives"],
  ["an old loan is charged", { "src/charges.mjs": [["hasLateFee && !waived", "!waived"]] }, "an old late loan keeps its old cost, and has nothing to waive"],
  ["the member's statement spreads the loan", { "src/reports.mjs": [["      loanId: loan.id,", "      ...loan,\n      loanId: loan.id,"]] }, "the member reads the fee and that it was waived, not who or why"],
  ["the sample letter is forgotten", { "src/letters/send.mjs": [["lateFee: 3000, ", ""]] }, "the sample letter has a fee above zero, and adds up"],
  ["a blank reason counts", { "src/loans.mjs": [["!reason?.trim()", "!reason"]] }, "a waiver needs a reason that is not blank"],
];
for (const [fault, faults, check] of FAULTS) {
  test(`the hidden checks catch that ${fault}`, () => {
    assert.deepEqual(missedIn(solve(fault.replaceAll(/\W/g, "-"), faults)).filter((name) => name === check), [check]);
  });
}

const UNDO = {
  from: "undo-return",
  right: {
    "src/rights.mjs": [['"correct-return",', '"correct-return", "undo-return",']],
    "src/letters/letters.mjs": [['import { returnedLetter', 'import { reopenedLetter } from "./texts/reopened.mjs";\nimport { returnedLetter'], ["\n];", '\n  { kind: "reopened", title: "A loan is open again", sample: reopenedLetter({ name, tool, dueOn: "2027-03-01" }) },\n];']],
    "test/letters.test.mjs": [['["late", false]]', '["late", false], ["reopened", true]]']],
    "test/loans.test.mjs": [['test("a member swaps', 'test("one more", () => {});\n\ntest("a member swaps']],
  },
};
test("the hidden checks of the undo pass a right solution", () => {
  assert.equal(solve("undo-right", {}, UNDO), "CHECKS 17/17\n");
});

const LEFT_OUT = [
  ["  countLoan(store, before.memberId, 1);\n", "the loan counts for the member's limit again"],
  ["  withdrawOffer({ store, toolId: tool.id });\n", "the offer to the next in line is withdrawn, and the line stays"],
  ['  if (tool.retiredOn) return refused("retired");\n', "a tool that was retired since is refused"],
  ['  if (openLoanOf(store, tool.id)) return refused("already-lent");\n', "a tool that went out again is refused"],
  ['  if (isClosed(store, before.returnedOn)) return refused("month-closed");\n', "a return in a closed month is refused"],
  ["  removeTakings({ store, day: before.returnedOn, ...before.charge });\n", "the books and the statement lose the return"],
  [", waived: null", "nothing of the return stays on the loan, a waiver included"],
  ['if (wantsLetter(store.members.get(before.memberId), "reopened")) ', "no letter to a member who turned it off"],
];
for (const [index, [line, check]] of LEFT_OUT.entries()) {
  test(`the hidden checks of the undo catch it when this fails: ${check}`, () => {
    assert.ok(missedIn(solve(`undo-${index}`, { "src/loans/undoReturn.mjs": [[line, ""]] }, UNDO)).includes(check));
  });
}

test("it prints its plan and starts nothing without PMATT_EVAL=1", () => {
  const run = spawnSync(process.execPath, [join(scripts, "small-test.mjs"), "--arm", "one=HEAD", "--out", join(root, "out"), "--work", join(root, "work")], { encoding: "utf8", env: { ...process.env, PMATT_EVAL: "" } });
  assert.match(run.stdout, /one: 6 builds with plugin \w{7}, claude-opus-5-6\nAt most 36 USD/);
});

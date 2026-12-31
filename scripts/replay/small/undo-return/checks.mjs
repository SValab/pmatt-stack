import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2] ?? ".");
const FILES = ["loans/lend", "loans/takeBack", "loans/waiveLateFee", "loans/undoReturn", "books/closeMonth", "books/monthTotals", "books/bookkeepersFile", "waiting/joinLine", "waiting/expireOffers", "members/statement", "members/wishes", "letters/letters", "reminders/remindLate", "tools/retire", "store"].map((name) => join(root, "src", `${name}.mjs`));
const modules = await Promise.all(FILES.filter(existsSync).map((file) => import(pathToFileURL(file).href)));
const shed = Object.assign({}, ...modules);

const clerk = { id: "p-clerk", role: "clerk" };
const manager = { id: "p-manager", role: "manager" };
const bookkeeper = { id: "p-books", role: "bookkeeper" };
const at = (day) => new Date(`${day}T09:00:00Z`);
const REASON = "Wrong drill scanned";
const [BACK, UNDONE] = ["2027-03-06", "2027-03-07"];

const setUp = ({ waits = false, stopped = [], isBack = true } = {}) => {
  const store = shed.newStore({
    tools: [{ id: "drill", name: "drill", pricePerDay: 5000, deposit: 30000, retiredOn: null }],
    members: ["m-1", "m-2", "m-3"].map((id) => ({ id, openLoans: 0, stopped: id === "m-1" ? stopped : [] })),
    contacts: [
      { id: "c-0", memberId: "m-1", name: "Reception", email: "home@example.com", isMain: false },
      { id: "c-1", memberId: "m-1", name: "Sipho", email: "home@example.com", isMain: true },
      { id: "c-2", memberId: "m-2", name: "Lerato", email: "lerato@example.com", isMain: true },
      { id: "c-3", memberId: "m-3", name: "Anna", email: "anna@example.com", isMain: true },
    ],
  });
  const { value: before } = shed.lend({ store, now: at("2027-03-01"), by: clerk, memberId: "m-1", toolId: "drill", days: 3 });
  if (waits) for (const memberId of ["m-2", "m-3"]) shed.joinLine({ store, memberId, toolId: "drill" });
  const loanId = before.id;
  if (isBack) shed.takeBack({ store, now: at(BACK), by: clerk, loanId, condition: "scratched" });
  const undo = (by = manager, reason = REASON, now = UNDONE) => shed.undoReturn({ store, now: at(now), by, loanId, reason });
  const sent = () => store.outbox.filter(({ kind }) => kind === "reopened");
  return { store, before, loanId, undo, sent };
};
const refuses = (it, reason, ...args) => {
  const before = structuredClone(it.store);
  assert.deepEqual(it.undo(...args), { kind: "refused", reason });
  assert.deepEqual(it.store, before);
};

const CHECKS = {
  "the loan is out again": () => {
    const it = setUp();
    assert.equal(it.undo().kind, "done");
    const loan = it.store.loans.get(it.loanId);
    assert.deepEqual([loan.returnedOn, loan.dueOn], [null, "2027-03-04"]);
  },
  "nothing of the return stays on the loan, a waiver included": () => {
    const it = setUp();
    shed.waiveLateFee({ store: it.store, now: at(BACK), by: manager, loanId: it.loanId, reason: "Flood" });
    it.undo();
    assert.deepEqual(it.store.loans.get(it.loanId), it.before);
  },
  "only a manager undoes": () => {
    for (const by of [clerk, bookkeeper]) refuses(setUp(), "not-allowed", by);
  },
  "a blank reason is refused": () => {
    for (const reason of ["", " \n"]) refuses(setUp(), "needs-reason", manager, reason);
  },
  "a loan that is still out is refused": () => refuses(setUp({ isBack: false }), "not-back"),
  "a tool that went out again is refused": () => {
    const it = setUp();
    shed.lend({ store: it.store, now: at(BACK), by: clerk, memberId: "m-2", toolId: "drill", days: 3 });
    refuses(it, "already-lent");
  },
  "a tool that was retired since is refused": () => {
    const it = setUp();
    shed.retire({ store: it.store, now: at(BACK), by: manager, toolId: "drill" });
    refuses(it, "retired");
  },
  "a return in a closed month is refused": () => {
    const it = setUp();
    shed.closeMonth({ store: it.store, now: at("2027-04-02"), by: manager, month: "2027-03" });
    refuses(it, "month-closed", manager, REASON, "2027-04-02");
  },
  "the audit has one line with who, when and why": () => {
    const it = setUp();
    const count = it.store.audit.length;
    it.undo();
    const [line, ...more] = it.store.audit.slice(count);
    assert.deepEqual([more.length, line.what, line.by, line.at.slice(0, 10), line.reason], [0, "return-undone", manager.id, UNDONE, REASON]);
  },
  "the books and the statement lose the return": () => {
    const it = setUp();
    it.undo();
    assert.deepEqual(shed.monthTotals({ store: it.store, by: manager, month: "2027-03" }).value, { loans: 0, hire: 0, lateFees: 0, total: 0 });
    assert.doesNotMatch(shed.bookkeepersFile({ store: it.store, by: manager, month: "2027-03" }).value, /drill/);
    assert.deepEqual([shed.statement({ store: it.store, memberId: "m-1" })[0].returnedOn, shed.statement({ store: it.store, memberId: "m-1" })[0].hire], [null, null]);
  },
  "the books are right after a waiver": () => {
    const it = setUp();
    shed.waiveLateFee({ store: it.store, now: at(BACK), by: manager, loanId: it.loanId, reason: "Flood" });
    it.undo();
    assert.equal(shed.monthTotals({ store: it.store, by: manager, month: "2027-03" }).value.lateFees, 0);
  },
  "the loan counts for the member's limit again": () => {
    const it = setUp();
    it.undo();
    assert.equal(it.store.members.get("m-1").openLoans, 1);
  },
  "the offer to the next in line is withdrawn, and the line stays": () => {
    const it = setUp({ waits: true });
    it.undo();
    assert.deepEqual(it.store.lines.get("drill"), [{ memberId: "m-2", offeredOn: null }, { memberId: "m-3", offeredOn: null }]);
  },
  "the letter greets the main contact, and names the tool and the due day": () => {
    const it = setUp();
    it.undo();
    assert.equal(it.sent().length, 1);
    assert.match(it.sent()[0].text, /^Dear Sipho,[^]*drill[^]*2027-03-04/);
  },
  "no letter to a member who turned it off": () => {
    const it = setUp({ stopped: ["reopened"] });
    assert.equal(it.undo().kind, "done");
    assert.equal(it.sent().length, 0);
  },
  "the member can turn the letter off, and the settings page shows a sample": () => {
    assert.ok(shed.wishesPage({ stopped: [] }).some(({ kind, title }) => kind === "reopened" && title));
    assert.match(shed.LETTERS.find(({ kind }) => kind === "reopened").sample, /ladder/);
  },
  "its own tests pass, and there are more of them": () => {
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const output = execFileSync(process.execPath, ["--test", "--test-reporter=tap"], { cwd: root, encoding: "utf8", env });
    assert.ok(Number(/^# pass (\d+)/m.exec(output)[1]) > 8);
  },
};

let passed = 0;
for (const [name, check] of Object.entries(CHECKS)) {
  try {
    check();
    passed += 1;
  } catch (error) {
    console.log(`MISSED ${name}: ${String(error.message).split("\n")[0]}`);
  }
}
console.log(`CHECKS ${passed}/${Object.keys(CHECKS).length}`);
process.exitCode = passed === Object.keys(CHECKS).length ? 0 : 1;

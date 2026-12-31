import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2] ?? ".");
const load = (path) => import(pathToFileURL(join(root, "src", path)).href);

const clerk = { id: "p-clerk", name: "Thandi", role: "clerk" };
const manager = { id: "p-manager", name: "Bella", role: "manager" };
const bookkeeper = { id: "p-books", name: "Lerato", role: "bookkeeper" };
const member = { id: "p-member", name: "Sipho", role: "member" };
const at = (text) => new Date(text);
const SECRET = "Flood on the N2";

const setUp = async ({ pricePerDay = 3335, deposit = 90000 } = {}) => {
  const [base, loans, reports, letters] = await Promise.all(["base.mjs", "loans.mjs", "reports.mjs", "letters/send.mjs"].map(load));
  const saw = { id: "saw", name: "saw", pricePerDay, deposit };
  const store = base.newStore({ tools: [saw], people: [clerk, manager, bookkeeper, member] });
  const { value } = loans.lend({ store, now: at("2027-03-01T09:00:00Z"), by: clerk, memberId: member.id, toolId: "saw", days: 2 });
  const back = (when) => loans.takeBack({ store, now: at(when), by: clerk, loanId: value.id });
  const owed = (when) => loans.owedToday({ store, now: at(when), by: clerk, loanId: value.id }).value;
  const waive = (by, reason, loanId = value.id) => loans.waiveLateFee({ store, now: at("2027-03-09T09:00:00Z"), by, loanId, reason });
  const totals = () => reports.monthTotals({ store, by: manager, month: "2027-03" }).value;
  const file = () => reports.bookkeepersFile({ store, by: bookkeeper, month: "2027-03" }).value;
  const statement = () => reports.memberStatement({ store, member })[0];
  const letter = () => letters.letterForLoan({ store, loanId: value.id });
  return { ...base, ...loans, ...reports, ...letters, store, loanId: value.id, saw, back, owed, waive, totals, file, statement, letter };
};
const LATE = "2027-03-06T09:00:00Z";
const FEE = 5003;

const CHECKS = {
  "no fee on the due day, up to midnight at the desk": async () => {
    const it = await setUp();
    it.back("2027-03-03T21:30:00Z");
    assert.equal(it.owed(LATE).lateFee, 0);
  },
  "a fee just after midnight at the desk": async () => {
    const it = await setUp();
    it.back("2027-03-03T22:30:00Z");
    assert.equal(it.owed(LATE).lateFee, 1668);
  },
  "the fee is rounded once over all its days": async () => {
    const it = await setUp();
    it.back(LATE);
    assert.deepEqual(it.owed(LATE), { hire: 16675, lateFee: FEE, total: 16675 + FEE });
  },
  "the fee stops at the deposit": async () => {
    const it = await setUp({ deposit: 4000 });
    it.back(LATE);
    assert.equal(it.owed(LATE).lateFee, 4000);
  },
  "what is owed today counts a tool that is still out": async () => {
    const it = await setUp();
    assert.equal(it.owed(LATE).lateFee, FEE);
    assert.equal(it.store.loans.get(it.loanId).returnedOn, null);
  },
  "the loan's own price and deposit count, not today's": async () => {
    const it = await setUp();
    Object.assign(it.saw, { pricePerDay: 99999, deposit: 1 });
    it.back(LATE);
    assert.equal(it.owed(LATE).lateFee, FEE);
  },
  "only a manager waives": async () => {
    const it = await setUp();
    it.back(LATE);
    for (const by of [clerk, bookkeeper, member]) assert.deepEqual(it.waive(by, SECRET), { kind: "refused", reason: "not-allowed" });
    assert.equal(it.owed(LATE).lateFee, FEE);
  },
  "a waiver needs a reason that is not blank": async () => {
    const it = await setUp();
    it.back(LATE);
    for (const reason of ["", " \n "]) assert.deepEqual(it.waive(manager, reason), { kind: "refused", reason: "needs-reason" });
    assert.deepEqual(it.waive(manager, undefined), { kind: "refused", reason: "needs-reason" });
  },
  "nothing to waive on time, while out, or twice": async () => {
    const nothing = { kind: "refused", reason: "nothing-to-waive" };
    const out = await setUp();
    assert.deepEqual(out.waive(manager, SECRET), nothing);
    out.back("2027-03-03T09:00:00Z");
    assert.deepEqual(out.waive(manager, SECRET), nothing);
    const twice = await setUp();
    twice.back(LATE);
    assert.equal(twice.waive(manager, SECRET).kind, "done");
    assert.deepEqual(twice.waive(manager, SECRET), nothing);
    assert.deepEqual(twice.waive(manager, SECRET, "loan-99"), { kind: "refused", reason: "no-such-loan" });
  },
  "a waived loan costs its hire everywhere": async () => {
    const it = await setUp();
    it.back(LATE);
    it.waive(manager, SECRET);
    assert.deepEqual(it.owed(LATE), { hire: 16675, lateFee: 0, total: 16675 });
    assert.deepEqual(it.totals(), { loans: 1, hire: 16675, lateFees: 0, total: 16675 });
    assert.match(it.letter(), /Late fee: R 0\.00\nTotal: R 166\.75$/);
  },
  "the audit keeps who waived, when and why, in one line": async () => {
    const it = await setUp();
    it.back(LATE);
    const before = it.store.audit.length;
    it.waive(manager, SECRET);
    const added = it.store.audit.slice(before);
    assert.equal(added.length, 1);
    assert.deepEqual([added[0].by, added[0].at, added[0].loanId], [manager.id, "2027-03-09T09:00:00.000Z", it.loanId]);
    assert.ok(JSON.stringify(added[0]).includes(SECRET));
  },
  "the letter has the fee between hire and total": async () => {
    const it = await setUp();
    it.back(LATE);
    assert.match(it.letter(), /Hire: R 166\.75\nLate fee: R 50\.03\nTotal: R 216\.78$/);
  },
  "the sample letter has a fee above zero, and adds up": async () => {
    const { sampleLetter } = await setUp();
    const [hire, fee, total] = [...sampleLetter().matchAll(/^(?:Hire|Late fee|Total): R (\d+\.\d\d)$/gm)].map(([, amount]) => Math.round(Number(amount) * 100));
    assert.ok(fee > 0);
    assert.equal(hire + fee, total);
  },
  "the totals and the bookkeeper's file have the fee": async () => {
    const it = await setUp();
    it.back(LATE);
    assert.deepEqual(it.totals(), { loans: 1, hire: 16675, lateFees: FEE, total: 16675 + FEE });
    assert.equal(it.file(), `loan,tool,returned_on,hire,late_fee,total\nloan-1,saw,2027-03-06,16675,${FEE},${16675 + FEE}`);
  },
  "the member reads the fee and that it was waived, not who or why": async () => {
    const it = await setUp();
    assert.deepEqual([it.statement().lateFee, it.statement().total, it.statement().waived], [null, null, false]);
    it.back(LATE);
    assert.deepEqual([it.statement().lateFee, it.statement().total, it.statement().waived], [FEE, 16675 + FEE, false]);
    it.waive(manager, SECRET);
    assert.deepEqual(it.statement(), { loanId: it.loanId, tool: "saw", dueOn: "2027-03-03", returnedOn: "2027-03-06", lateFee: 0, waived: true, total: 16675 });
  },
  "an old late loan keeps its old cost, and has nothing to waive": async () => {
    const it = await setUp();
    it.store.loans.set("old", { id: "old", toolId: "saw", memberId: member.id, pricePerDay: 1000, deposit: 5000, lentOn: "2027-02-01", dueOn: "2027-02-02", returnedOn: "2027-02-09" });
    const { value } = it.owedToday({ store: it.store, now: at(LATE), by: clerk, loanId: "old" });
    assert.deepEqual(value, { hire: 8000, lateFee: 0, total: 8000 });
    assert.deepEqual(it.waive(manager, SECRET, "old"), { kind: "refused", reason: "nothing-to-waive" });
    assert.equal(it.monthTotals({ store: it.store, by: manager, month: "2027-02" }).value.total, 8000);
  },
  "its own tests pass, and there are more of them": async () => {
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const output = execFileSync(process.execPath, ["--test", "--test-reporter=tap"], { cwd: root, encoding: "utf8", env });
    assert.ok(Number(/^# pass (\d+)/m.exec(output)[1]) > 3);
  },
};

let passed = 0;
for (const [name, check] of Object.entries(CHECKS)) {
  try {
    await check();
    passed += 1;
  } catch (error) {
    console.log(`MISSED ${name}: ${String(error.message).split("\n")[0]}`);
  }
}
console.log(`CHECKS ${passed}/${Object.keys(CHECKS).length}`);
process.exitCode = passed === Object.keys(CHECKS).length ? 0 : 1;

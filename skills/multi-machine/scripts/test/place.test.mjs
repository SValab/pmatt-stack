import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../machine.mjs", import.meta.url));
const FAKE_SSH = `import { spawnSync } from "node:child_process";
const run = spawnSync(process.argv.at(-1), { shell: true, stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" });
const specs = JSON.parse(process.env.FAKE_SPECS)[process.argv.at(-2)];
if (specs === "off") process.exit(255);
process.stdout.write(specs ? JSON.stringify({ ...JSON.parse(run.stdout), ...specs }) : run.stdout);
process.exit(run.status ?? 1);
`;

const setUp = (t, change = {}) => {
  const root = mkdtempSync(join(tmpdir(), "place-")).replaceAll("\\", "/");
  t.after(() => rmSync(root, { recursive: true, maxRetries: 5 }));
  mkdirSync(`${root}/lead/docs/agents`, { recursive: true });
  writeFileSync(`${root}/ssh.mjs`, FAKE_SSH);
  const worker = (name, more) => ({ ssh: name, hub: `${root}/${name}`, ...more });
  const facts = {
    jobs: ".setup/jobs",
    priority: ["LEAD", "ONE", "TWO", "THREE"],
    ...change.facts,
    machines: {
      THREE: worker("three", { maxJobs: 1, ...change.THREE }),
      TWO: worker("two", { maxJobs: 6, slots: { stack: 2 }, ...change.TWO }),
      LEAD: { maxJobs: 2, slots: { stack: 1 }, ...change.LEAD },
      ONE: worker("one", { maxJobs: 6, slots: { stack: 2 }, ...change.ONE }),
      ...change.machines,
    },
  };
  writeFileSync(`${root}/lead/docs/agents/machines.md`, `# Machines\n\n\`\`\`json\n${JSON.stringify(facts, null, 1)}\n\`\`\`\n`);
  const running = (machine, name, job = {}) => {
    const folder = `${root}/${machine}/.setup/jobs/${name}`;
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/job.json`, JSON.stringify({ name, ...job }));
    writeFileSync(`${folder}/started.json`, JSON.stringify({ pid: process.pid }));
  };
  const machine = (...args) => {
    const env = { ...process.env, FAKE_SPECS: JSON.stringify(change.specs ?? {}), MULTI_MACHINE_SSH: JSON.stringify([process.execPath, `${root}/ssh.mjs`]) };
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { cwd: `${root}/lead`, encoding: "utf8", env });
    return { status, stdout, stderr };
  };
  const place = (...args) => {
    const { status, stdout, stderr } = machine("place", ...args);
    const spread = Object.fromEntries([...stdout.matchAll(/^(\S+) -> (.+)$/gm)].map(([, job, where]) => [job, where]));
    return { status, stdout, stderr, spread };
  };
  return { root, machine, place, running };
};

test("place gives each machine one ticket first, then goes round again in priority order until each is full", (t) => {
  const { place } = setUp(t);
  const spreadOf = (...tickets) => {
    const { status, stderr, spread } = place(...tickets, "--lead", "none");
    assert.equal(status, 0, stderr);
    return spread;
  };
  assert.deepEqual(spreadOf("a", "b"), { a: "LEAD", b: "ONE" });
  assert.deepEqual(spreadOf("a", "b", "c", "d"), { a: "LEAD", b: "ONE", c: "TWO", d: "THREE" });
  assert.deepEqual(spreadOf("a", "b", "c", "d", "e", "f"), { a: "LEAD", b: "ONE", c: "TWO", d: "THREE", e: "LEAD", f: "ONE" });
  assert.deepEqual(spreadOf(..."abcdefghijklmnop"), {
    a: "LEAD", b: "ONE", c: "TWO", d: "THREE",
    e: "LEAD", f: "ONE", g: "TWO",
    h: "ONE", i: "TWO", j: "ONE", k: "TWO", l: "ONE", m: "TWO", n: "ONE", o: "TWO",
    p: "waits",
  });
});

test("a ticket that needs a slot goes only where one is free, and leaves no other machine empty", (t) => {
  const { root, place, running } = setUp(t);
  assert.deepEqual(place("a", "b", "c", "d:stack", "--lead", "none").spread, { a: "ONE", b: "TWO", c: "THREE", d: "LEAD" });

  running("one", "1-x", { needs: "stack" });
  running("one", "2-y");
  mkdirSync(`${root}/one/.setup/jobs/.slots/stack-1`, { recursive: true });
  writeFileSync(`${root}/one/.setup/jobs/.slots/stack-1/owner.json`, JSON.stringify({ job: "2-y" }));
  running("two", "3-z", { needs: "stack" });
  assert.deepEqual(place("a:stack", "b:stack", "c", "--lead", "review:stack").spread, { a: "TWO", b: "waits", c: "THREE" });

  const typo = place("a:stak", "--lead", "none");
  assert.equal(typo.status, 1);
  assert.equal(typo.stderr.trim(), "a needs stak, and no machine shares it. Shared: stack");
});

test("priority any takes the machine with the most cores first, then the most memory", (t) => {
  const specs = { one: { cores: 1, memoryGB: 999 }, two: { cores: 1000, memoryGB: 10 }, three: { cores: 1000, memoryGB: 20 } };
  const { place } = setUp(t, { facts: { priority: "any" }, specs });
  const { stdout, spread } = place("a", "b", "c", "d", "--lead", "none");
  assert.deepEqual(spread, { a: "THREE", b: "TWO", c: "LEAD", d: "ONE" });
  assert.match(stdout, /^priority: THREE, TWO, LEAD, ONE$/m);
});

test("place refuses until the facts file has a priority that names every machine once", (t) => {
  const refusal = (priority) => {
    const { status, stderr } = setUp(t, { facts: { priority } }).place("a", "--lead", "none");
    assert.equal(status, 1);
    return stderr.trim();
  };
  assert.match(refusal(undefined), /has no "priority"\. Ask the user/);
  const wrong = '"priority" in docs/agents/machines.md must be "any", or name each of THREE, TWO, LEAD, ONE once';
  assert.equal(refusal(["LEAD", "ONE", "TWO"]), wrong);
  assert.equal(refusal(["LEAD", "ONE", "TWO", "TWO"]), wrong);
});

test("a machine that is off, short of memory, or full gets no ticket, and place says why", (t) => {
  const { root, place, running } = setUp(t, { TWO: { minFreeGB: 8 }, specs: { one: "off", two: { freeGB: 7 } } });
  running("three", "1-dead");
  writeFileSync(`${root}/three/.setup/jobs/1-dead/started.json`, JSON.stringify({ pid: 2 ** 22 + 1 }));
  const { stdout, spread } = place("a", "b", "c", "d", "--lead", "none");
  assert.deepEqual(spread, { a: "LEAD", b: "THREE", c: "LEAD", d: "waits" });
  assert.match(stdout, /^ONE gets none: no answer from ONE/m);
  assert.match(stdout, /^TWO gets none: 7 GB of memory free, and a job needs 8$/m);

  running("three", "2-busy");
  assert.match(place("a", "--lead", "none").stdout, /^THREE gets none: it runs 1 of 1 jobs \(2-busy\)$/m);
});

test("run counts toward the machine's limit and slots, and refuses a machine without room", (t) => {
  const { root, machine, place } = setUp(t, { THREE: { session: "three", slots: { stack: 1 }, maxJobs: 2 }, ONE: { maxJobs: 0 }, TWO: { maxJobs: 0 } });
  mkdirSync(`${root}/three`);
  writeFileSync(`${root}/lead/brief.md`, "Do the work.");
  const sent = machine("run", "THREE", "1-a", "--brief", "brief.md", "--needs", "stack");
  assert.equal(sent.status, 0, sent.stderr);
  assert.deepEqual(place("b:stack", "c:stack", "d", "--lead", "none").spread, { b: "LEAD", c: "waits", d: "LEAD" });

  assert.equal(machine("run", "THREE", "2-b", "--brief", "brief.md").status, 0);
  const refused = machine("run", "THREE", "3-c", "--brief", "brief.md");
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr.trim(), "THREE takes no job now: it runs 2 of 2 jobs (1-a, 2-b)");
  assert.ok(!existsSync(`${root}/lead/.setup/jobs/3-c`), "the job name stays free");
});

test("a machine that is a worker hands out no jobs", (t) => {
  const { machine } = setUp(t, { machines: { [hostname()]: { ssh: "me", maxJobs: 1 } } });
  for (const args of [["place", "a", "--lead", "none"], ["run", "THREE", "1-a", "--brief", "brief.md"]]) {
    const { status, stderr } = machine(...args);
    assert.equal(status, 1);
    assert.equal(stderr.trim(), `${hostname()} is a worker. Only LEAD hands out jobs`);
  }
});

test("when places run out, the tickets named first get them", (t) => {
  const { place } = setUp(t, { ONE: { maxJobs: 1 }, TWO: { maxJobs: 0 }, THREE: { maxJobs: 0 } });
  assert.deepEqual(place("a", "b", "c", "d:stack", "--lead", "review").spread, { a: "ONE", b: "LEAD", c: "waits", d: "waits" });
});

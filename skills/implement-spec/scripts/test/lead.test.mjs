import { suite, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../lead.mjs", import.meta.url));
const plugin = fileURLToPath(new URL("../../../../", import.meta.url));
const FAKE_SSH = `import { spawnSync } from "node:child_process";
process.exit(spawnSync(process.argv.at(-1), { shell: true, stdio: "inherit" }).status ?? 1);
`;
const FAKE_CLAUDE = `import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const brief = readFileSync(0, "utf8");
console.log(JSON.stringify({ type: "system", subtype: "init", plugins: [{ name: "pmatt-stack", path: ${JSON.stringify(plugin)} }] }));
if (brief.includes("OVERLOADED")) {
  console.log(JSON.stringify({ type: "result", is_error: true, result: "API Error: overloaded", permission_denials: [] }));
  process.exit(1);
}
const worktree = /Worktree: \`([^\`]+)\`/.exec(brief)[1];
writeFileSync(worktree + "/made.txt", (/make (\\w+)/.exec(brief)?.[1] ?? "work") + "\\n", { flag: "a" });
execSync("git add made.txt && git -c user.name=t -c user.email=t@example.com commit -qm made", { cwd: worktree });
writeFileSync(/Report: \`([^\`]+)\`/.exec(brief)[1], "Result: done\\nChecks: pass\\n\\n## Done\\n- Works.\\n\\n## Comments\\n\\nAll good.\\n");
console.log(JSON.stringify({ type: "result", is_error: false, result: "final", permission_denials: [] }));
`;
const RUN_LOG = `# Run log: demo

## Facts

- Remote: none
- Integration branch: \`phase-1\`, cut from main at abc1234
- Suite command: \`git --version\`
- Suite cores: 0

## Agents

| Seq | Agent id | Role | Ticket | Branch | Worktree | State | Started | Stuck after | Plugin |
|---|---|---|---|---|---|---|---|---|---|

## Merges

| Ticket | Branch | Kind | Sha | Suite | Minutes |
|---|---|---|---|---|---|

## Rules cited

| Rule | Tickets |
|---|---|
| no-default-exports | 02 |
`;
const TICKET = `# 07: Price list

Status: ready-for-agent

- [ ] The list shows prices.
`;

const git = (cwd, ...args) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
};

const setUp = (t, { settings = {}, box = {} } = {}) => {
  const root = mkdtempSync(join(tmpdir(), "lead-")).replaceAll("\\", "/");
  t.after(() => rmSync(root, { recursive: true, maxRetries: 5 }));
  const [home, worker] = [`${root}/lead`, `${root}/worker`];
  const spec = `${home}/.scratch/demo`;
  const write = (file, text) => {
    mkdirSync(dirname(`${spec}/${file}`), { recursive: true });
    writeFileSync(`${spec}/${file}`, text);
  };
  mkdirSync(`${home}/docs/agents`, { recursive: true });
  mkdirSync(`${home}/app`);
  mkdirSync(worker);
  writeFileSync(`${root}/ssh.mjs`, FAKE_SSH);
  writeFileSync(`${root}/claude.mjs`, FAKE_CLAUDE);
  const facts = {
    jobs: ".setup/jobs",
    claude: [process.execPath, `${root}/claude.mjs`],
    env: { STACK: "none" },
    repos: { app: { prepare: "echo $STACK > prepared.txt" } },
    machines: { LEAD: { maxJobs: 1, slots: { stack: 1 } }, BOX: { ssh: "box", hub: worker, maxJobs: 2, slots: { stack: 1 }, ...box } },
  };
  writeFileSync(`${home}/docs/agents/machines.md`, `# Machines\n\n\`\`\`json\n${JSON.stringify(facts)}\n\`\`\`\n`);
  git(`${home}/app`, "init", "-q", "-b", "main");
  git(`${home}/app`, "config", "user.name", "t");
  git(`${home}/app`, "config", "user.email", "t@example.com");
  writeFileSync(`${home}/app/.gitignore`, "prepared.txt\n");
  git(`${home}/app`, "add", ".");
  git(`${home}/app`, "commit", "-qm", "first");
  git(`${home}/app`, "branch", "phase-1");
  cpSync(`${home}/app`, `${worker}/app`, { recursive: true });
  write("run-log.md", RUN_LOG);
  write("spec.md", "# Spec\n");
  write("issues/07-price-list.md", TICKET);
  write("lead.json", JSON.stringify({ goal: "Goal: a shop.", repo: "app", brief: ["- Static command: `lint`"], ...settings }));
  const leadIn = (cwd) => async (...args) => {
    const child = spawn(process.execPath, [script, ".scratch/demo", ...args], {
      cwd,
      env: { ...process.env, MULTI_MACHINE_SSH: JSON.stringify([process.execPath, `${root}/ssh.mjs`]), MULTI_MACHINE_RETRY_MS: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const output = { stdout: "", stderr: "" };
    for (const name of ["stdout", "stderr"]) child[name].setEncoding("utf8").on("data", (part) => (output[name] += part));
    const [status] = await once(child, "close");
    return { status, ...output };
  };
  const read = (file) => readFileSync(`${spec}/${file}`, "utf8");
  const agents = () => [...read("run-log.md").split("## Merges")[0].matchAll(/^\| \d+ \| (.*) \|$/gm)].map(([, row]) => row.split(" | ")).map(([id, role, ticket, branch, , state]) => [id, role, ticket, branch, state].join(" "));
  const job = (name) => JSON.parse(readFileSync(`${home}/.setup/jobs/${name}/job.json`, "utf8"));
  return { root, home, worker, spec, write, read, job, lead: leadIn(home), leadIn, agents };
};

const cases = [];
const test = (name, run) => cases.push([name, run]);

test("send writes the brief of a ticket, logs the implementer, and runs the job on a new branch from the integration branch", async (t) => {
  const { home, lead, read, write, agents } = setUp(t);
  write("extra/07.md", "Take the names from ticket 03.\n");
  const { status, stdout, stderr } = await lead("send", "implementer", "07-impl", "07", "box");
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list running"]);
  const brief = read("briefs/07-impl.md");
  for (const part of [
    "# Job 07-impl: implement ticket 07: Price list",
    "Goal: a shop.",
    "references/implementer.md",
    "/worker/.scratch/demo/issues/07-price-list.md",
    "/worker/.worktrees/app/phase-1-07-price-list",
    "- Static command: `lint`",
    "- no-default-exports (tickets 02)",
    "Take the names from ticket 03.",
    "Start no shared resource",
  ]) assert.ok(brief.includes(part), `${part} is not in:\n${brief}`);
  assert.equal(git(`${home}/app`, "log", "--format=%s", "phase-1..phase-1-07-price-list"), "made");
  assert.match(read("reports/07-impl.md"), /^Result: done/);
});

test("a job, its row in the run log, and its digest name the plugin's commit", async (t) => {
  const { lead, read, job } = setUp(t);
  const commit = spawnSync("git", ["describe", "--always", "--dirty", "--abbrev=7", "--exclude=*"], { cwd: plugin, encoding: "utf8" }).stdout.trim();
  assert.equal((await lead("send", "implementer", "07-impl", "07", "box")).status, 0);
  assert.equal(job("07-impl").plugin, commit);
  assert.ok(read("run-log.md").includes(`| +3h | ${commit} |`), read("run-log.md"));
  assert.ok((await lead("take", "07-impl")).stdout.includes(`Plugin: ${commit}\n`));
});

test("a ticket with an app slot gives its implementer the slot, and no other job", async (t) => {
  const { lead, read, write } = setUp(t);
  write("issues/07-price-list.md", TICKET.replace("Status:", "**App slot:** `stack`\n\nStatus:"));
  write("extra/fix-07.md", "1. [blocking] A wrong price.\n");
  await lead("send", "implementer", "07-impl", "07", "box");
  await lead("send", "fixer", "07-fix", "07", "box");
  assert.match(read("briefs/07-impl.md"), /You may use one `stack`/);
  assert.doesNotMatch(read("briefs/07-impl.md"), /no app/);
  assert.match(read("briefs/07-fix.md"), /Start no shared resource and no app/);
});

test("a simple fix pass runs on the cheaper model only when lead.json names one", async (t) => {
  for (const [settings, model] of [[{}, []], [{ simpleFixModel: "sonnet" }, ["--model", "sonnet"]]]) {
    const { lead, write, job } = setUp(t, { settings });
    write("extra/fix-07.md", "1. [garden] A word.\n");
    await lead("send", "fixer", "07-fix", "07", "box", "--simple");
    await lead("send", "fixer", "07-again", "07", "box");
    assert.deepEqual(job("07-fix").claude.slice(2), model);
    assert.deepEqual(job("07-again").claude.slice(2), []);
  }
  const { lead } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "box", "--simple")).status, 1);
});

test("every command works in a linked worktree, where a relative path starts at the project folder, and says where it looked outside a project", async (t) => {
  const { root, home, leadIn, read, write } = setUp(t);
  const tree = `${root}/elsewhere`;
  git(`${home}/app`, "worktree", "add", "-q", "--detach", tree);
  const lead = leadIn(tree);
  write("extra/07.md", "First.\n");
  write("notes.txt", "@@ extra/07.md\nSecond.\n");
  assert.equal((await lead("note", ".scratch/demo/notes.txt")).status, 0);
  assert.equal(read("extra/07.md"), "First.\n\nSecond.\n");
  const { status, stdout, stderr } = await lead("send", "implementer", "07-impl", "07", "BOX");
  assert.equal(status, 0, stdout + stderr);
  assert.match(read("briefs/07-impl.md"), /Second\./);
  assert.equal((await lead("take", "07-impl")).status, 0);

  const outside = await leadIn(root)("take", "07-impl");
  assert.deepEqual([outside.status, outside.stderr.trim()], [1, `no docs/agents/machines.md in ${root} or above it`]);
  for (const folder of [home, root]) {
    const { status, stderr } = await leadIn(folder)();
    assert.equal(status, 2);
    assert.match(stderr, /^usage: node lead\.mjs/);
  }
});

test("send to a fixer needs its findings, goes on from the ticket's branch, and marks the review done", async (t) => {
  const { home, lead, read, write, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  assert.equal((await lead("take", "07-impl")).status, 0);
  const without = await lead("send", "fixer", "07-fix", "07", "BOX");
  assert.equal(without.status, 1);
  assert.match(without.stderr, /extra\/fix-07\.md/);
  assert.equal(agents().length, 2);
  write("extra/fix-07.md", "- blocking: the price has no currency\n");
  const { status, stdout, stderr } = await lead("send", "fixer", "07-fix", "07", "BOX", "--needs", "stack");
  assert.equal(status, 0, stdout + stderr);
  assert.match(read("briefs/07-fix.md"), /references\/fixer\.md[\s\S]*You may use one `stack`[\s\S]*the price has no currency/);
  assert.doesNotMatch(read("briefs/07-fix.md"), /no-default-exports/);
  assert.equal(git(`${home}/app`, "rev-list", "--count", "phase-1..phase-1-07-price-list"), "2");
  assert.deepEqual(agents().slice(1), ["review-07 reviewers 07 phase-1-07-price-list done", "box:07-fix fixer 07 phase-1-07-price-list running"]);
});

test("a job that its machine refused is marked not sent, and the same name can be sent again", async (t) => {
  const { home, lead, agents } = setUp(t, { box: { maxJobs: 0 } });
  const refused = await lead("send", "implementer", "07-impl", "07", "BOX");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /takes no job now/);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list not sent"]);
  const doc = `${home}/docs/agents/machines.md`;
  writeFileSync(doc, readFileSync(doc, "utf8").replace('"maxJobs":0', '"maxJobs":2'));
  const again = await lead("send", "implementer", "07-impl", "07", "BOX");
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list running"]);
});

test("send without a ticket file sends the brief that the lead wrote, on a branch named after the integration branch", async (t) => {
  const { lead, read, write, agents } = setUp(t);
  const without = await lead("send", "verifier", "check-1", "check-prices", "BOX");
  assert.equal(without.status, 1);
  assert.match(without.stderr, /briefs\/check-1\.md/);
  write("briefs/check-1.md", "Check it: make sure\n");
  const { status, stdout, stderr } = await lead("send", "verifier", "check-1", "check-prices", "BOX");
  assert.equal(status, 0, stdout + stderr);
  assert.equal(read("briefs/check-1.md"), "Check it: make sure\n");
  assert.deepEqual(agents(), ["box:check-1 verifier check-prices phase-1-check-prices running"]);
});

test("send keeps a brief that the lead wrote under the name of a ticket's job", async (t) => {
  const { lead, read, write, agents } = setUp(t);
  write("briefs/07-impl.md", "My own words\n");
  const { status, stderr } = await lead("send", "implementer", "07-impl", "07", "BOX");
  assert.equal(status, 1);
  assert.match(stderr, /07-impl\.md/);
  assert.equal(read("briefs/07-impl.md"), "My own words\n");
  assert.deepEqual(agents(), []);
});

test("send to the lead's own machine makes a prepared worktree and prints the brief for a subagent", async (t) => {
  const { home, lead, agents } = setUp(t);
  const { status, stdout, stderr } = await lead("send", "implementer", "07-impl", "07", "LEAD");
  assert.equal(status, 0, stdout + stderr);
  const worktree = `${home}/.worktrees/app/phase-1-07-price-list`;
  assert.equal(readFileSync(`${worktree}/prepared.txt`, "utf8").trim(), "none");
  assert.match(stdout, /briefs\/07-impl\.md/);
  assert.deepEqual(agents(), ["lead:07-impl implementer 07 phase-1-07-price-list running"]);
  assert.ok(!existsSync(`${home}/.setup/jobs/07-impl`));
});

test("take prints a job's result, comments and commits, and starts the review of an implementer's work only", async (t) => {
  const { lead, write, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  const taken = await lead("take", "07-impl");
  assert.equal(taken.status, 0, taken.stderr);
  assert.match(taken.stdout, /Result: done\nChecks: pass[\s\S]*- Works\.[\s\S]*All good\.[\s\S]*[0-9a-f]{7,} made[\s\S]*1 file changed/);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list done", "review-07 reviewers 07 phase-1-07-price-list running"]);
  write("extra/fix-07.md", "- a finding\n");
  assert.equal((await lead("send", "fixer", "07-fix", "07", "BOX")).status, 0);
  assert.equal((await lead("take", "07-fix")).status, 0);
  assert.deepEqual(agents().slice(1), ["review-07 reviewers 07 phase-1-07-price-list done", "box:07-fix fixer 07 phase-1-07-price-list done"]);
});

test("take names the tests without a proof above the work, for an implementer always and for a fixer that reports such tests", async (t) => {
  const { lead, write, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  const unproved = "Result: done\nChecks: pass\nTests in no slice:\n- a price in cents. Why: the code existed. Break: none\nBreaks: not run\n\n## Done\n- Works.\n";
  const noField = /^CHECK the report: it has no `Tests in no slice:` field/m;
  assert.match((await lead("take", "07-impl")).stdout, noField);
  write("reports/07-impl.md", unproved);
  const { stdout } = await lead("take", "07-impl");
  assert.match(stdout, /^Checks: pass\n(Minutes: .*\n)?(Plugin: .*\n)?UNPROVED a price in cents\. Why: the code existed\. Break: none\n\n## Done/m);
  assert.match(agents()[1], /^review-07 .* running$/);
  write("extra/fix-07.md", "- a finding\n");
  assert.equal((await lead("send", "fixer", "07-fix", "07", "BOX")).status, 0);
  write("reports/07-fix.md", "Result: done\n\n## Comments\nI left the tests in no slice alone.\n");
  assert.doesNotMatch((await lead("take", "07-fix")).stdout, noField);
  write("reports/07-fix.md", unproved);
  assert.match((await lead("take", "07-fix")).stdout, /^UNPROVED a price in cents/m);
  write("reports/07-impl.md", "Result: blocked\n");
  assert.doesNotMatch((await lead("take", "07-impl")).stdout, noField);
});

test("take marks a blocked job blocked and starts no review, and changes nothing without a report", async (t) => {
  const { spec, lead, write, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  write("reports/07-impl.md", "Result: blocked\n\n## Comments\n\nNo key.\n");
  assert.equal((await lead("take", "07-impl")).status, 0);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list blocked"]);
  rmSync(`${spec}/reports/07-impl.md`);
  assert.equal((await lead("take", "07-impl")).status, 1);
  assert.equal((await lead("take", "unknown")).status, 1);
  assert.equal(agents().length, 1);
});

test("resume sends a stopped job again under a new name, to the same machine and branch", async (t) => {
  const { home, lead, read, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  const { status, stdout, stderr } = await lead("resume", "07-impl", "07-again");
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list stopped", "box:07-again implementer 07 phase-1-07-price-list running"]);
  assert.match(read("briefs/07-again.md"), /^# Job 07-again: continue the stopped job 07-impl\n[\s\S]*keep them[\s\S]*implement ticket 07: Price list/);
  assert.equal(git(`${home}/app`, "rev-list", "--count", "phase-1..phase-1-07-price-list"), "2");
});

const withTwoTickets = (t) => {
  const kit = setUp(t);
  kit.write("issues/08-basket.md", TICKET.replace("07: Price list", "08: Basket"));
  git(`${kit.home}/app`, "worktree", "add", "-q", `${kit.home}/.worktrees/app/phase-1`, "phase-1");
  const build = (branch, file, text) => {
    const tree = `${kit.home}/.worktrees/app/${branch}`;
    git(`${kit.home}/app`, "worktree", "add", "-q", "-b", branch, tree, "main");
    writeFileSync(`${tree}/${file}`, text);
    git(tree, "add", ".");
    git(tree, "commit", "-qm", branch);
    return tree;
  };
  const merges = () => [...kit.read("run-log.md").split("## Merges")[1].matchAll(/^\| (\d+) \| (\S+) \| (\S+) /gm)].map(([, ...row]) => row.join(" "));
  return { ...kit, build, merges };
};

test("merge takes tickets by number, merges them in order into the integration branch, and finishes the batch", async (t) => {
  const { home, lead, build, merges } = withTwoTickets(t);
  build("phase-1-07-price-list", "prices.txt", "1");
  const basket = build("phase-1-08-basket", "basket.txt", "1");
  writeFileSync(`${basket}/basket.txt`, "2");
  const dirty = await lead("merge", "07", "08");
  assert.equal(dirty.status, 1);
  assert.match(dirty.stderr, /phase-1-08-basket has uncommitted work/);
  assert.deepEqual(merges(), []);
  git(basket, "commit", "-qam", "two");
  const { status, stdout, stderr } = await lead("merge", "07", "08");
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(merges(), ["07 phase-1-07-price-list fast-forward", "08 phase-1-08-basket merge"]);
  assert.ok(existsSync(`${home}/.worktrees/app/phase-1/basket.txt`));
  assert.ok(!existsSync(basket));
});

test("merge finishes the branches that merged, and exits 3 when another one conflicts", async (t) => {
  const { lead, build, merges } = withTwoTickets(t);
  build("phase-1-07-price-list", "same.txt", "1");
  const basket = build("phase-1-08-basket", "same.txt", "2");
  const { status, stdout } = await lead("merge", "07", "08");
  assert.equal(status, 3);
  assert.match(stdout, /conflict merging phase-1-08-basket/);
  assert.deepEqual(merges(), ["07 phase-1-07-price-list fast-forward"]);
  assert.ok(existsSync(basket));
});

test("note appends each block to its file, and appends nothing when one target is missing or outside the spec folder", async (t) => {
  const { home, lead, read, write } = setUp(t);
  write("extra/08.md", "First.\n");
  write("notes.txt", "@@ extra/08.md\nSecond with \`code\` and an apostrophe's tail.\n\n@@ spec.md\nA line.\n");
  assert.equal((await lead("note", ".scratch/demo/notes.txt")).status, 0);
  assert.equal(read("extra/08.md"), "First.\n\nSecond with \`code\` and an apostrophe's tail.\n");
  assert.equal(read("spec.md"), "# Spec\n\nA line.\n");
  for (const target of ["extra/99.md", "../../app/.gitignore"]) {
    write("notes.txt", `@@ spec.md\nLost.\n\n@@ ${target}\nLost.\n`);
    assert.equal((await lead("note", ".scratch/demo/notes.txt")).status, 1);
  }
  assert.equal(read("spec.md"), "# Spec\n\nA line.\n");
  assert.equal(readFileSync(`${home}/app/.gitignore`, "utf8"), "prepared.txt\n");
});

test("close closes each merged ticket whose criteria are all ticked, and says why another one stays open", async (t) => {
  const { lead, read, write } = setUp(t);
  const ticked = TICKET.replace("[ ]", "[x]");
  write("issues/08-basket.md", `${ticked}\n## Comments\n\nEarlier.\n`);
  write("issues/09-search.md", ticked.replace("Status: ready-for-agent", "**Status:** ready-for-agent"));
  write("issues/10-login.md", ticked);
  write("run-log.md", RUN_LOG.replace("| Ticket | Branch | Kind | Sha | Suite | Minutes |\n|---|---|---|---|---|---|\n", (rows) => `${rows}| 07 | b | merge | aaa1111 | pass | 1 |\n| 08 | b | merge | bbb2222 | pass | 1 |\n| 09 | b | merge | ccc3333 | pass | 1 |\n`));
  const { status, stdout, stderr } = await lead("close", "In `main` since abc.");
  assert.equal(status, 0, stderr);
  assert.match(stdout, /07 stays open: [^\n]*criteria/);
  assert.match(stdout, /10 stays open: [^\n]*merge/);
  assert.equal(read("issues/07-price-list.md"), TICKET);
  assert.match(read("issues/08-basket.md"), /^Status: closed$[\s\S]*Earlier\.\n\n\d{4}-\d\d-\d\d\. Closed: merged into `phase-1` in bbb2222\. In `main` since abc\.\n$/m);
  assert.match(read("issues/09-search.md"), /^\*\*Status:\*\* closed$[\s\S]*## Comments\n\n\d{4}/m);
  const before = read("issues/08-basket.md");
  assert.equal((await lead("close", "Again.")).status, 0);
  assert.equal(read("issues/08-basket.md"), before);
});

test("wait-memory exits 0 once that much memory is free, and 1 when it stays short", async () => {
  const wait = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../wait-memory.mjs", import.meta.url)), ...args], { encoding: "utf8" });
  assert.equal(wait("0.01").status, 0);
  const short = wait("1000000", "0");
  assert.equal(short.status, 1);
  assert.match(short.stdout, /1000000 GB/);
  assert.equal(wait("much").status, 2);
});

test("take logs a failed job as failed, prints its error, and starts no review", async (t) => {
  const { lead, write, agents } = setUp(t);
  write("extra/07.md", "OVERLOADED\n");
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 1);
  const { stdout } = await lead("take", "07-impl");
  assert.match(stdout, /API Error: overloaded/);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list failed"]);
});

test("take refuses work whose last commit is not on the lead's branch", async (t) => {
  const { home, lead, agents } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  git(`${home}/.worktrees/app/phase-1-07-price-list`, "reset", "-q", "--hard", "phase-1");
  const { status, stderr } = await lead("take", "07-impl");
  assert.equal(status, 1);
  assert.match(stderr, /phase-1-07-price-list lacks [0-9a-f]{10}/);
  assert.deepEqual(agents(), ["box:07-impl implementer 07 phase-1-07-price-list running"]);
});

test("send and resume refuse a name that a job already used, and leave its brief and its row alone", async (t) => {
  const { home, lead, read, agents } = setUp(t);
  mkdirSync(`${home}/.setup/jobs/old-name`, { recursive: true });
  assert.match((await lead("send", "implementer", "old-name", "07", "BOX")).stderr, /new name/);
  assert.deepEqual(agents(), []);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD")).status, 0);
  const brief = read("briefs/07-impl.md");
  assert.match((await lead("send", "implementer", "07-impl", "07", "BOX")).stderr, /new name/);
  assert.match((await lead("resume", "07-impl", "07-impl")).stderr, /new name/);
  assert.equal(read("briefs/07-impl.md"), brief);
  assert.deepEqual(agents(), ["lead:07-impl implementer 07 phase-1-07-price-list running"]);
});

test("send on the lead's machine logs no agent until the worktree is prepared", async (t) => {
  const { home, lead, agents } = setUp(t);
  const doc = `${home}/docs/agents/machines.md`;
  const text = readFileSync(doc, "utf8");
  writeFileSync(doc, text.replace("echo $STACK > prepared.txt", "exit 4"));
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD")).status, 1);
  assert.deepEqual(agents(), []);
  writeFileSync(doc, text);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD")).status, 0);
});

test("resume starts a branch that never came back from the commit that the stopped job started from", async (t) => {
  const { home, lead } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "BOX")).status, 0);
  git(`${home}/app`, "worktree", "remove", "--force", `${home}/.worktrees/app/phase-1-07-price-list`);
  git(`${home}/app`, "branch", "-D", "phase-1-07-price-list");
  git(`${home}/app`, "checkout", "-q", "phase-1");
  git(`${home}/app`, "commit", "-q", "--allow-empty", "-m", "another ticket");
  const { status, stdout, stderr } = await lead("resume", "07-impl", "07-again");
  assert.equal(status, 0, stdout + stderr);
  assert.equal(git(`${home}/app`, "log", "--format=%s", "phase-1-07-price-list"), "made\nmade\nfirst");
});

test("send to a verifier with a ticket's number also needs the brief that the lead wrote", async (t) => {
  const { lead, agents } = setUp(t);
  const { status, stderr } = await lead("send", "verifier", "07-verify", "07", "BOX");
  assert.equal(status, 1);
  assert.match(stderr, /briefs\/07-verify\.md/);
  assert.deepEqual(agents(), []);
});

test("merge can run again after a suite that gave no result, with the variables of the lead's machine", async (t) => {
  const { lead, read, write, build, merges } = withTwoTickets(t);
  build("phase-1-07-price-list", "prices.txt", "1");
  const log = read("run-log.md");
  write("run-log.md", log.replace("git --version", "exit 125"));
  assert.equal((await lead("merge", "07")).status, 1);
  assert.deepEqual(merges(), []);
  write("run-log.md", log.replace("git --version", "node -e process.exit(process.env.STACK==='none'?0:1)"));
  const { status, stdout, stderr } = await lead("merge", "07");
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(merges(), ["07 phase-1-07-price-list fast-forward"]);
});

test("merge --passed skips the suite that passed at the tip", async (t) => {
  const { home, lead, read, write, build, merges } = withTwoTickets(t);
  build("phase-1-07-price-list", "prices.txt", "1");
  const tree = `${home}/.worktrees/app/phase-1`;
  git(tree, "merge", "-q", "phase-1-07-price-list");
  write("run-log.md", read("run-log.md").replace("git --version", "exit 1"));
  const { status, stdout, stderr } = await lead("merge", "07", "--passed", git(tree, "rev-parse", "HEAD"));
  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(merges(), ["07 phase-1-07-price-list fast-forward"]);
});

test("the brief of a job on the lead's machine names that machine's variables and limits", async (t) => {
  const { home, lead, read } = setUp(t);
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD", "--needs", "stack")).status, 0);
  const brief = read("briefs/07-impl.md");
  assert.ok(brief.includes("export STACK='none'"), brief);
  assert.ok(brief.includes(`"Limits on each machine" in \`${home}/docs/agents/machines.md\``), brief);
});

test("send reads the integration branch that a hub's run log names for the repo", async (t) => {
  const { lead, read, write, agents } = setUp(t);
  write("run-log.md", read("run-log.md").replace("- Integration branch:", "- Integration branch (other): wrong\n- Integration branch (app):"));
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD")).status, 0);
  assert.deepEqual(agents(), ["lead:07-impl implementer 07 phase-1-07-price-list running"]);
});

test("note adds nothing when text stands above the first block, or a target is a folder", async (t) => {
  const { lead, read, write } = setUp(t);
  for (const text of ["Lost.\n@@ spec.md\nKept.\n", "@@ spec.md\nTwice.\n\n@@ issues\nFolder.\n"]) {
    write("notes.txt", text);
    assert.equal((await lead("note", ".scratch/demo/notes.txt")).status, 1);
  }
  assert.equal(read("spec.md"), "# Spec\n");
});

test("a job name that another machine refused belongs to the machine that took it, and to its own ticket", async (t) => {
  const { home, lead, write, agents } = setUp(t, { box: { maxJobs: 0 } });
  write("issues/08-basket.md", TICKET.replace("07: Price list", "08: Basket"));
  assert.equal((await lead("send", "implementer", "07-impl", "07", "LEAD")).status, 0);
  assert.equal((await lead("send", "implementer", "job", "07", "BOX")).status, 1);
  assert.match((await lead("send", "implementer", "job", "08", "BOX")).stderr, /new name/);
  const doc = `${home}/docs/agents/machines.md`;
  writeFileSync(doc, readFileSync(doc, "utf8").replace('"maxJobs":0', '"maxJobs":2'));
  assert.equal((await lead("send", "implementer", "job", "07", "LEAD")).status, 0);
  write("reports/job.md", "Result: done\n");
  assert.equal((await lead("take", "job")).status, 0);
  assert.deepEqual(agents().slice(1, 3), ["box:job implementer 07 phase-1-07-price-list not sent", "lead:job implementer 07 phase-1-07-price-list done"]);
});

suite("lead", { concurrency: 5 }, () => {
  for (const [name, run] of cases) nodeTest(name, run);
});

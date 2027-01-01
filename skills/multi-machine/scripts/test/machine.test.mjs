import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bash } from "../shell.mjs";

const script = fileURLToPath(new URL("../machine.mjs", import.meta.url));
const FAKE_SSH = `import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const failures = import.meta.dirname + "/failures";
const left = existsSync(failures) ? Number(readFileSync(failures, "utf8")) : 0;
if (left) {
  writeFileSync(failures, String(left - 1));
  process.exit(255);
}
// Over SSH, Windows finds its own tar. In Git Bash on the lead, GNU tar comes first.
if (process.platform === "win32") process.env.PATH = process.env.SystemRoot + "\\\\System32;" + process.env.PATH;
const run = spawnSync(process.argv.at(-1), { shell: true, stdio: "inherit" });
process.exit(run.status ?? 1);
`;
const FAKE_CLAUDE = `import { execSync, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
const brief = readFileSync(0, "utf8");
if (process.argv.includes("--resume")) {
  for (let waits = 0; waits < 200 && existsSync("hold"); waits += 1) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  console.log(JSON.stringify({ type: "result", is_error: false, result: process.argv[process.argv.indexOf("--resume") + 1] + " went on", permission_denials: [] }));
  process.exit();
}
const worktree = /Worktree: \`([^\`]+)\`/.exec(brief)?.[1];
const report = /Report: \`([^\`]+)\`/.exec(brief)[1];
const hub = report.split("/.setup/")[0];
const say = (line) => console.log(JSON.stringify(line));
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const leaveACommandWithoutParent = () => {
  writeFileSync(hub + "/left.mjs", "import { writeFileSync } from 'node:fs'; writeFileSync(import.meta.dirname + '/left.pid', String(process.pid)); setTimeout(() => {}, 60_000);");
  spawn(process.env.BASH_HERE, ["-c", "node " + hub + "/left.mjs &"], { detached: true, stdio: "ignore" }).unref();
  while (!existsSync(hub + "/left.pid")) pause(50);
};
if (brief.includes("CRASH")) process.exit(3);
if (brief.includes("LEAVE A COMMAND")) leaveACommandWithoutParent();
if (brief.includes("AT THE LIMIT")) {
  console.log(JSON.stringify({ type: "result", is_error: true, session_id: "s-1", result: /AT THE LIMIT: (.*)/.exec(brief)[1], permission_denials: [] }));
  process.exit(1);
}
if (worktree) {
  writeFileSync(worktree + "/made.txt", readFileSync(worktree + "/prepared.txt", "utf8"));
  execSync("git add made.txt && git commit -qm made", { cwd: worktree });
}
mkdirSync(hub + "/evidence", { recursive: true });
writeFileSync(hub + "/evidence/log.txt", "seen with stack " + process.env.STACK);
if (brief.includes("MOVE MAIN")) {
  execSync("git init -q -b main other", { cwd: hub });
  const commits = (folder) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: hub + "/" + folder }).status === 0;
  const git = (...args) => spawnSync("git", args, { cwd: worktree }).status === 0;
  writeFileSync(hub + "/evidence/commits.json", JSON.stringify({ mainCheckout: commits("app"), fromWorktree: git("update-ref", "refs/heads/main", "HEAD"), packRefs: git("pack-refs", "--all"), otherRepo: commits("other"), clone: git("clone", "-q", hub + "/other", hub + "/cloned") }));
}
if (brief.includes("SAY WHERE")) writeFileSync("where.json", JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), policy: process.env.PSExecutionPolicyPreference ?? "its own" }));
if (brief.includes("NEVER ENDS")) {
  leaveACommandWithoutParent();
  writeFileSync(report, "the report\\r\\nin two lines\\r\\n");
  say({ type: "result", is_error: false, result: "the report\\nin two lines", permission_denials: [] });
  for (const lastTry = Date.now() + 20_000; Date.now() < lastTry; pause(200)) say({ type: "system", subtype: "task_updated" });
  process.exit();
}
writeFileSync(report, "the report");
if (brief.includes("GOES ON")) {
  const longerThanTheGrace = 2500;
  say({ type: "result", is_error: false, result: "I wait for the suite.", permission_denials: [] });
  pause(longerThanTheGrace);
  say({ type: "system", subtype: "init" });
  say({ type: "result", is_error: false, result: "the report", permission_denials: [] });
  pause(300);
  say({ type: "system", subtype: "init" });
  pause(longerThanTheGrace);
  writeFileSync(hub + "/evidence/log.txt", "it went on");
}
console.log(JSON.stringify({ type: "result", is_error: false, result: "final", permission_denials: [] }));
`;

const sh = (args, cwd) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
};
const setUp = (t, machine = {}) => {
  const root = mkdtempSync(join(tmpdir(), "machine-")).replaceAll("\\", "/");
  t.after(() => rmSync(root, { recursive: true, maxRetries: 5 }));
  const [lead, worker] = [`${root}/lead`, `${root}/worker`];
  mkdirSync(`${lead}/docs/agents`, { recursive: true });
  mkdirSync(`${lead}/app`);
  mkdirSync(worker);
  writeFileSync(`${root}/ssh.mjs`, FAKE_SSH);
  writeFileSync(`${root}/claude.mjs`, FAKE_CLAUDE);
  const facts = {
    jobs: ".setup/jobs",
    claude: [process.execPath, `${root}/claude.mjs`],
    repos: { app: { prepare: "echo ready > prepared.txt" } },
    env: { STACK: "none" },
    machines: { LEAD: { maxJobs: 1 }, BOX: { ssh: "box", hub: worker, maxJobs: 2, slots: { stack: 1 }, ...machine }, RELAY: { ssh: "relay", hub: `${root}/relay`, maxJobs: 1, session: "relay-session" } },
  };
  writeFileSync(`${lead}/docs/agents/machines.md`, `# Machines\n\n\`\`\`json\n${JSON.stringify(facts, null, 1)}\n\`\`\`\n`);
  writeFileSync(`${lead}/brief.md`, "Do the work.");
  sh(["init", "-q", "-b", "main"], `${lead}/app`);
  sh(["config", "user.name", "t"], `${lead}/app`);
  sh(["config", "user.email", "t@example.com"], `${lead}/app`);
  writeFileSync(`${lead}/app/.gitignore`, "prepared.txt\n");
  sh(["add", "."], `${lead}/app`);
  sh(["commit", "-qm", "first"], `${lead}/app`);
  cpSync(`${lead}/app`, `${worker}/app`, { recursive: true });
  const runIn = (cwd) => (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: { ...process.env, MULTI_MACHINE_SSH: JSON.stringify([process.execPath, `${root}/ssh.mjs`]), MULTI_MACHINE_RETRY_MS: "1", MULTI_MACHINE_REPORT_GRACE_MS: "1000", BASH_HERE: bash } });
  const refuseLogins = (times) => writeFileSync(`${root}/failures`, String(times));
  return { root, lead, worker, run: runIn(lead), runIn, refuseLogins };
};
const commitOn = (lead, branch, file) => {
  sh(["checkout", "-q", "-B", branch], `${lead}/app`);
  writeFileSync(`${lead}/app/${file}`, file);
  sh(["add", "."], `${lead}/app`);
  sh(["commit", "-qm", file], `${lead}/app`);
  sh(["checkout", "-q", "main"], `${lead}/app`);
};

test("run sends a branch the worker lacks, and brings back its commit, report, and files", (t) => {
  const { lead, worker, run } = setUp(t);
  commitOn(lead, "ticket", "from-lead.txt");
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--collect", "evidence", "--report", "reports/1.md");
  assert.equal(status, 0, stdout + stderr);
  const back = `${lead}/.worktrees/app/ticket`;
  assert.equal(readFileSync(`${back}/made.txt`, "utf8").trim(), "ready");
  assert.ok(existsSync(`${back}/from-lead.txt`));
  assert.equal(readFileSync(`${lead}/evidence/log.txt`, "utf8"), "seen with stack none");
  assert.equal(readFileSync(`${lead}/reports/1.md`, "utf8"), "the report");
  assert.match(stdout, /1-build on BOX: done/);
  assert.doesNotMatch(stdout, /^CLOSED/m);
  assert.ok(existsSync(`${worker}/docs/agents/machines.md`));
  assert.equal(sh(["for-each-ref", "refs/sent", "refs/fetched"], `${lead}/app`), "");

  const again = run("run", "BOX", "1-build", "--brief", "brief.md");
  assert.equal(again.status, 1);
  assert.match(again.stderr, /Give each job a new name/);
  const inTheWorktreeOfExec = run("run", "BOX", "2-build", "--brief", "brief.md", "--repo", "app", "--branch", "exec-1", "--from", "main");
  assert.equal(inTheWorktreeOfExec.status, 1);
  assert.match(inTheWorktreeOfExec.stderr, /exec keeps its own worktree under the name exec-1/);

  writeFileSync(`${back}/review.txt`, "x");
  sh(["add", "."], back);
  sh(["commit", "-qm", "lead's own fix"], back);
  const refused = run("clean", "BOX", "1-build", "--worktree");
  assert.equal(refused.status, 0, refused.stderr);
  assert.ok(!existsSync(`${worker}/.worktrees/app/ticket`));
  assert.ok(!existsSync(`${worker}/.setup/jobs/1-build`));
  assert.equal(run("run", "BOX", "1-build", "--brief", "brief.md").status, 0, "the name is free again");
});

test("every command works in any folder of the project and in a linked worktree, and a relative path starts at the project folder", (t) => {
  const { root, lead, worker, runIn } = setUp(t);
  const [inside, elsewhere] = [`${lead}/.worktrees/app/side`, `${root}/elsewhere`];
  for (const tree of [inside, elsewhere]) {
    sh(["worktree", "add", "-q", "--detach", tree], `${lead}/app`);
    mkdirSync(`${tree}/docs/agents`, { recursive: true });
    writeFileSync(`${tree}/docs/agents/machines.md`, "a copy that git holds, which is not the project's");
    writeFileSync(`${tree}/brief.md`, "CRASH");
  }
  writeFileSync(`${lead}/notes.md`, "from the project");
  assert.match(runIn(`${lead}/app`)("check", "BOX").stdout, /^BOX: \d+ cores/);
  const { stdout, stderr, status } = runIn(inside)("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--file", "notes.md", "--collect", "evidence", "--report", "reports/1.md");
  assert.equal(status, 0, stdout + stderr);
  assert.equal(readFileSync(`${worker}/notes.md`, "utf8"), "from the project");
  assert.ok(existsSync(`${lead}/evidence/log.txt`));
  rmSync(`${lead}/reports`, { recursive: true });
  assert.equal(runIn(elsewhere)("wait", "BOX", "1-build").status, 0);
  assert.equal(readFileSync(`${lead}/reports/1.md`, "utf8"), "the report");
  assert.equal(runIn(elsewhere)("clean", "BOX", "1-build", "--worktree").status, 0);
  assert.ok(!existsSync(`${lead}/.setup/jobs/1-build`));

  const outside = runIn(root)("check");
  assert.equal(outside.status, 1);
  assert.equal(outside.stderr.trim(), `no docs/agents/machines.md in ${root} or above it`);
});

test("a file named twice, or also inside a folder that is sent, replaces the older one on the worker", (t) => {
  const { lead, worker, run } = setUp(t);
  for (const [root, text] of [[worker, "old"], [lead, "new"]]) {
    mkdirSync(`${root}/notes`);
    writeFileSync(`${root}/notes/1.md`, text);
  }
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", ...["docs/agents/machines.md", "notes/1.md", "notes", "notes/"].flatMap((path) => ["--file", path]));
  assert.equal(status, 0, stdout + stderr);
  assert.equal(readFileSync(`${worker}/notes/1.md`, "utf8"), "new");
  assert.ok(existsSync(`${worker}/docs/agents/machines.md`));
});

test("a job starts in its own worktree, may use the project folder, and brings back files from both", (t) => {
  const { lead, worker, run } = setUp(t);
  writeFileSync(`${lead}/brief.md`, "SAY WHERE");
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--collect", "where.json", "--collect", "evidence");
  assert.equal(status, 0, stdout + stderr);
  const { cwd, args, policy } = JSON.parse(readFileSync(`${lead}/where.json`, "utf8"));
  assert.equal(cwd.replaceAll("\\", "/"), `${worker}/.worktrees/app/ticket`);
  assert.deepEqual(args, ["--add-dir", worker, "--output-format", "stream-json", "--verbose"]);
  assert.equal(policy, "its own", "the job object is made with PowerShell, whose policy stays out of the session");
  assert.equal(readFileSync(`${lead}/evidence/log.txt`, "utf8"), "seen with stack none");
});

test("a job cannot move the branch of the worker's main checkout, and can commit elsewhere", (t) => {
  const { lead, worker, run } = setUp(t);
  const before = sh(["rev-parse", "main"], `${worker}/app`);
  writeFileSync(`${lead}/brief.md`, "MOVE MAIN");
  const { stdout, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--collect", "evidence");
  assert.equal(status, 0, stdout);
  const commits = JSON.parse(readFileSync(`${lead}/evidence/commits.json`, "utf8"));
  const oldGit = !spawnSync("git", ["hook", "list", "-h"], { encoding: "utf8" }).stdout.includes("git hook list");
  assert.equal(/^UNGUARDED on BOX/m.test(stdout), oldGit);
  if (oldGit) return;
  assert.deepEqual(commits, { mainCheckout: false, fromWorktree: false, packRefs: true, otherRepo: true, clone: true });
  assert.equal(sh(["rev-parse", "main"], `${worker}/app`), before);
  assert.equal(readFileSync(`${lead}/.worktrees/app/ticket/made.txt`, "utf8").trim(), "ready");
});

test("a second job on the same branch moves the worker's worktree forward", (t) => {
  const { lead, worker, run } = setUp(t);
  assert.equal(run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main").status, 0);
  const back = `${lead}/.worktrees/app/ticket`;
  writeFileSync(`${back}/lead.txt`, "x");
  sh(["add", "lead.txt"], back);
  sh(["rm", "-q", "made.txt"], back);
  sh(["commit", "-qm", "lead"], back);
  const second = run("run", "BOX", "2-fix", "--brief", "brief.md", "--repo", "app", "--branch", "ticket");
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.ok(existsSync(`${worker}/.worktrees/app/ticket/lead.txt`));
  assert.equal(sh(["rev-list", "--count", "main..ticket"], `${lead}/app`), "3");

  const old = run("clean", "BOX", "1-build", "--worktree");
  assert.equal(old.status, 1);
  assert.match(old.stderr, /Bring the newer work back first/);
  assert.ok(existsSync(`${worker}/.worktrees/app/ticket`));
});

test("clean refuses a machine that did not get the job, and removes the folder here when the one there is gone", (t) => {
  const { lead, worker, run } = setUp(t);
  assert.equal(run("run", "BOX", "1-build", "--brief", "brief.md").status, 0);
  const wrong = run("clean", "RELAY", "1-build");
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /1-build was sent to BOX, not to RELAY/);
  assert.ok(existsSync(`${lead}/.setup/jobs/1-build`));
  rmSync(`${worker}/.setup/jobs/1-build`, { recursive: true });
  assert.equal(run("clean", "BOX", "1-build").status, 0);
  assert.ok(!existsSync(`${lead}/.setup/jobs/1-build`));
});

test("clean keeps the worktree there while the lead lacks its last commit", (t) => {
  const { lead, worker, run } = setUp(t);
  writeFileSync(`${lead}/evidence`, "a file where the job made a folder");
  assert.equal(run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--collect", "evidence").status, 1);
  const refused = run("clean", "BOX", "1-build", "--worktree");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /lacks \w{10}, the last commit of 1-build/);
  assert.ok(existsSync(`${worker}/.worktrees/app/ticket/made.txt`));
  rmSync(`${lead}/evidence`);
  assert.equal(run("wait", "BOX", "1-build").status, 0);
  assert.equal(run("clean", "BOX", "1-build", "--worktree").status, 0);
});

const FAKE_DOCKER = `import { readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
const file = import.meta.dirname + "/images.json";
const images = JSON.parse(readFileSync(file, "utf8"));
const args = process.argv.slice(2);
if (args[1] === "ls") {
  const wanted = args.filter((arg) => arg.startsWith("reference=")).map((arg) => arg.slice("reference=".length));
  console.log(images.filter((image) => wanted.some((pattern) => posix.matchesGlob(image, pattern))).join("\\n"));
} else {
  const names = args.slice(2);
  const inUse = names.filter((name) => name.startsWith("busy"));
  writeFileSync(file, JSON.stringify(images.filter((image) => !names.includes(image) || inUse.includes(image))));
  for (const name of inUse) console.error("Error response from daemon: conflict: " + name + " is in use");
  process.exit(inUse.length ? 1 : 0);
}
`;

test("clean --worktree removes the images that the worktree built, by the names in the facts file, and no others", (t) => {
  const { root, lead, run } = setUp(t);
  const facts = `${lead}/docs/agents/machines.md`;
  writeFileSync(facts, readFileSync(facts, "utf8").replace('"prepare":', '"images": ["*:{worktree}-check-[0-9]", "tests:{worktree}"],\n"prepare":'));
  const others = ["app:ticket-check-map-check-1", "app:ticket-2-check-1", "app:other-check-1", "tests:latest", "postgres:18"];
  writeFileSync(`${root}/docker.mjs`, FAKE_DOCKER);
  writeFileSync(`${root}/images.json`, JSON.stringify(["app:ticket-check-1", "web:ticket-check-2", "tests:ticket", "busy:ticket-check-1", ...others]));
  process.env.MULTI_MACHINE_DOCKER = JSON.stringify([process.execPath, `${root}/docker.mjs`]);
  t.after(() => { delete process.env.MULTI_MACHINE_DOCKER; });
  for (const [job, branch] of [["1-build", "Ticket"], ["2-build", "later"]]) assert.equal(run("run", "BOX", job, "--brief", "brief.md", "--repo", "app", "--branch", branch, "--from", "main").status, 0);
  const images = () => JSON.parse(readFileSync(`${root}/images.json`, "utf8"));

  const { stdout, stderr, status } = run("clean", "BOX", "1-build", "--worktree");
  assert.equal(status, 0, stderr);
  assert.match(stdout, /^1-build: removed from BOX and from here, with 3 images$/m);
  assert.match(stdout, /^IMAGES KEPT on BOX: .*busy:ticket-check-1 is in use$/m);
  assert.deepEqual(images(), ["busy:ticket-check-1", ...others]);

  const safe = readFileSync(facts, "utf8");
  writeFileSync(facts, safe.replace("tests:{worktree}", "tests:*"));
  const tooWide = run("clean", "BOX", "2-build", "--worktree");
  assert.equal(tooWide.status, 1);
  assert.match(tooWide.stderr, /tests:\*, which would remove images of other worktrees/);
  assert.deepEqual(images(), ["busy:ticket-check-1", ...others]);
  writeFileSync(facts, safe);

  process.env.MULTI_MACHINE_DOCKER = JSON.stringify([`${root}/no-docker-here`]);
  const withoutDocker = run("clean", "BOX", "2-build", "--worktree");
  assert.equal(withoutDocker.status, 0, withoutDocker.stderr);
  assert.match(withoutDocker.stdout, /^2-build: removed from BOX and from here\nIMAGES KEPT on BOX: .*ENOENT/);
});

test("a job whose claude dies comes back as failed", (t) => {
  const { lead, run } = setUp(t);
  writeFileSync(`${lead}/brief.md`, "CRASH");
  const { stdout, status } = run("run", "BOX", "1-crash", "--brief", "brief.md");
  assert.equal(status, 1);
  assert.match(stdout, /1-crash on BOX: FAILED/);
  assert.match(stdout, /claude ended with 3 and no result/);
});

const isRunning = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

test("a job closes once its session gave the report, and ends a command there that never ends", (t) => {
  const { lead, worker, run } = setUp(t);
  writeFileSync(`${lead}/brief.md`, "NEVER ENDS");
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--collect", "evidence", "--report", "reports/1.md");
  assert.equal(status, 0, stdout + stderr);
  assert.match(stdout, /^1-build on BOX: done in \S+ min\nCLOSED on BOX: /);
  assert.ok(!isRunning(Number(readFileSync(`${worker}/left.pid`, "utf8"))));
  assert.equal(readFileSync(`${lead}/reports/1.md`, "utf8"), "the report\r\nin two lines\r\n");
  assert.equal(readFileSync(`${lead}/evidence/log.txt`, "utf8"), "seen with stack none");
  assert.equal(readFileSync(`${lead}/.worktrees/app/ticket/made.txt`, "utf8").trim(), "ready");
});

test("a session that waits for its own command, or goes on after its report, is not ended", (t) => {
  const { lead, run } = setUp(t);
  writeFileSync(`${lead}/brief.md`, "GOES ON");
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--collect", "evidence");
  assert.equal(status, 0, stdout + stderr);
  assert.doesNotMatch(stdout, /^CLOSED/m);
  assert.equal(readFileSync(`${lead}/evidence/log.txt`, "utf8"), "it went on");
});

const clockOf = (time) => `${time.getHours() % 12 || 12}:${String(time.getMinutes()).padStart(2, "0")}${time.getHours() < 12 ? "am" : "pm"}`;
const until = async (condition) => {
  for (let tries = 0; tries < 200 && !condition(); tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(condition(), String(condition));
};

test("a job at the 5-hour limit waits, keeps new jobs away, and goes on in the same session", async (t) => {
  const { lead, worker, run } = setUp(t, { session: "box-session" });
  const reset = new Date(Date.now() + 3_600_000);
  writeFileSync(`${lead}/brief.md`, `AT THE LIMIT: You've hit your 5-hour limit · resets ${clockOf(reset)} (Africa/Johannesburg)`);
  run("run", "BOX", "1-build", "--brief", "brief.md");
  const folder = `${worker}/.setup/jobs/1-build`;
  const job = spawn(process.execPath, [`${folder}/run-job.mjs`]);
  t.after(() => job.kill());
  const ended = new Promise((resolve) => job.on("close", resolve));
  await until(() => existsSync(`${folder}/limit.json`));
  const shown = new Date(reset.getTime() + 60_000).toTimeString().slice(0, 5);
  assert.match(run("check", "BOX").stdout, new RegExp(`job 1-build: running, at its usage limit until ${shown}`));
  assert.match(run("run", "BOX", "2-next", "--brief", "brief.md").stderr, new RegExp(`BOX takes no job now: 1-build is at the usage limit until ${shown}`));
  rmSync(`${folder}/limit.json`);
  assert.equal(await ended, 0);
  assert.match(run("wait", "BOX", "1-build").stdout, /s-1 went on/);
});

test("a job goes on by itself after the reset, keeps the commands that it started, and does not count as quiet", async (t) => {
  const { lead, worker, run } = setUp(t, { session: "box-session" });
  writeFileSync(`${lead}/brief.md`, `AT THE LIMIT: You've hit your 5-hour limit · resets ${clockOf(new Date())} (Africa/Johannesburg)\nLEAVE A COMMAND`);
  run("run", "BOX", "1-build", "--brief", "brief.md");
  const folder = `${worker}/.setup/jobs/1-build`;
  writeFileSync(`${worker}/hold`, "");
  const job = spawn(process.execPath, [`${folder}/run-job.mjs`], { env: { ...process.env, MULTI_MACHINE_RESET_MARGIN_MS: "4000", BASH_HERE: bash } });
  t.after(() => job.kill());
  const ended = new Promise((resolve) => job.on("close", resolve));
  await until(() => existsSync(`${folder}/limit.json`));
  const longAgo = new Date(Date.now() - 4 * 3_600_000);
  for (const file of ["claude.jsonl", "started.json", "job.json"]) utimesSync(`${folder}/${file}`, longAgo, longAgo);
  await until(() => !existsSync(`${folder}/limit.json`));
  assert.match(run("check", "BOX").stdout, /job 1-build: running, last output 0 min ago/);
  const leftCommand = Number(readFileSync(`${worker}/left.pid`, "utf8"));
  assert.ok(isRunning(leftCommand));
  rmSync(`${worker}/hold`);
  assert.equal(await ended, 0);
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.ok(isRunning(leftCommand), "a command that the session left behind outlives the job");
  process.kill(leftCommand);
  await until(() => !isRunning(leftCommand));
});

test("a job at a limit of another kind comes back as failed", (t) => {
  const { lead, run } = setUp(t);
  writeFileSync(`${lead}/brief.md`, "AT THE LIMIT: You've hit your weekly limit · resets Dec 30 at 3pm (Africa/Johannesburg)");
  const { stdout, status } = run("run", "BOX", "1-build", "--brief", "brief.md");
  assert.equal(status, 1);
  assert.match(stdout, /weekly limit/);
});

test("run refuses a job whose brief or tickets name a file or a branch that the worker lacks", (t) => {
  const { lead, worker, run } = setUp(t);
  mkdirSync(`${lead}/.scratch/shots`, { recursive: true });
  for (const file of ["ticket.md", "design.md", "linked.md", "shots/a.png", "known.md"]) writeFileSync(`${lead}/.scratch/${file}`, "x");
  mkdirSync(`${worker}/.scratch`);
  writeFileSync(`${worker}/.scratch/known.md`, "x");
  writeFileSync(`${lead}/.scratch/ticket.md`, "Build it as `.scratch/design.md` says (.scratch/shots/a.png, .scratch/design.md:3-9). See .scratch/linked.md#layout and the branches `look-j`, look-k and same-tip, .scratch/known.md:3-9, .scratch/gone.md and app/.gitignore.");
  writeFileSync(`${lead}/brief.md`, `Do \`${lead}/.scratch/ticket.md\` on ticket, which starts from main.`);
  for (const folder of [lead, worker]) sh(["branch", "same-tip"], `${folder}/app`);
  sh(["branch", "look-j"], `${worker}/app`);
  commitOn(lead, "look-j", "look.txt");
  commitOn(lead, "look-k", "k.txt");
  const send = (name, ...more) => run("run", "BOX", name, "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main", "--file", ".scratch/ticket.md", ...more);

  const tipOf = (branch) => sh(["rev-parse", branch], `${lead}/app`).slice(0, 10);
  const refused = send("1-build");
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr.trim(), `BOX lacks what the brief or a sent file names:
  .scratch/design.md
  .scratch/shots/a.png
  .scratch/linked.md
  branch look-j at ${tipOf("look-j")}
  branch look-k at ${tipOf("look-k")}
Send a file with --file and a branch with --with, or pass --without <path or branch> for each one that the job does not need.`);
  assert.ok(!existsSync(`${lead}/.setup/jobs/1-build`));

  const sent = send("1-build", "--file", ".scratch/design.md", "--file", ".scratch/linked.md", "--with", "look-j", "--without", "look-k", "--without", ".scratch/shots/a.png");
  assert.equal(sent.status, 0, sent.stdout + sent.stderr);
  assert.equal(sh(["show", "lead/look-j:look.txt"], `${worker}/app`), "look.txt");
  assert.match(readFileSync(`${worker}/.setup/jobs/1-build/brief.md`, "utf8"), /look-j` is here as `lead\/look-j`/);

  const next = send("2-build", "--branch", "ticket-2", "--without", ".scratch/shots/a.png", "--without", "look-k");
  assert.equal(next.stderr.split("\n")[1], `  branch look-j at ${tipOf("look-j")}`, "an earlier job got it, and this one must be told where it is");
});

test("a relay machine gets a message to send, and wait brings the work back", (t) => {
  const { worker, run } = setUp(t, { session: "box-session" });
  const sent = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main");
  assert.match(sent.stdout, /name starts with "box-session"/);
  const command = /^node (.*run-job\.mjs)$/m.exec(sent.stdout)[1];
  assert.equal(command, `${worker}/.setup/jobs/1-build/run-job.mjs`);
  assert.equal(spawnSync(process.execPath, [command]).status, 0);
  assert.match(run("wait", "BOX", "1-build").stdout, /the report/);
});

test("a project folder that is itself the repo sends a job and cleans up", (t) => {
  const { lead, worker, run } = setUp(t);
  const facts = readFileSync(`${lead}/docs/agents/machines.md`, "utf8").replace('"app": {', '".": {');
  for (const folder of [lead, worker]) {
    rmSync(`${folder}/app`, { recursive: true });
    mkdirSync(`${folder}/docs/agents`, { recursive: true });
    writeFileSync(`${folder}/docs/agents/machines.md`, facts);
  }
  writeFileSync(`${lead}/.gitignore`, "/.setup/\n/.worktrees/\n/evidence/\nprepared.txt\n");
  sh(["init", "-q", "-b", "main"], lead);
  sh(["config", "user.name", "t"], lead);
  sh(["config", "user.email", "t@example.com"], lead);
  sh(["add", "."], lead);
  sh(["commit", "-qm", "first"], lead);
  rmSync(worker, { recursive: true });
  cpSync(lead, worker, { recursive: true });
  const { stdout, stderr, status } = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", ".", "--branch", "ticket", "--from", "main");
  assert.equal(status, 0, stderr + stdout);
  assert.equal(readFileSync(`${lead}/.worktrees/ticket/made.txt`, "utf8").trim(), "ready");
  assert.equal(sh(["status", "--porcelain"], lead), "");
  assert.equal(sh(["status", "--porcelain"], worker), "");
  assert.match(run("check", "BOX").stdout, /\. at \w+/);
  const cleaned = run("clean", "BOX", "1-build", "--worktree");
  assert.equal(cleaned.status, 0, cleaned.stderr);
  assert.ok(!existsSync(`${worker}/.worktrees/ticket`));
});

test("clean on a relay machine deletes nothing itself, and its message deletes the job there", (t) => {
  const { worker, run } = setUp(t, { session: "box-session" });
  const sent = run("run", "BOX", "1-build", "--brief", "brief.md", "--repo", "app", "--branch", "ticket", "--from", "main");
  spawnSync(process.execPath, [/^node (.*run-job\.mjs)$/m.exec(sent.stdout)[1]]);
  run("wait", "BOX", "1-build");
  const asked = run("clean", "BOX", "1-build", "--worktree");
  assert.match(asked.stdout, /name starts with "box-session"/);
  assert.match(asked.stdout, new RegExp(`deletes the worktree ${worker}/.worktrees/app/ticket`));
  assert.ok(existsSync(`${worker}/.worktrees/app/ticket/made.txt`));
  const [, script, request] = /^node (\S+) (\S+)$/m.exec(asked.stdout);
  assert.equal(spawnSync(process.execPath, [script, request], { encoding: "utf8" }).stdout.trim(), '{"state":"removed"}');
  assert.match(run("clean", "BOX", "1-build", "--worktree").stdout, /1-build: removed from BOX and from here/);
  assert.equal(run("clean", "BOX", "1-build").status, 1);
  assert.ok(!existsSync(`${worker}/.worktrees/app/ticket`));
  assert.ok(!existsSync(`${worker}/.setup/jobs/1-build`));
});

test("wait keeps trying while the machine refuses logins for a while, and gives up in the end", (t) => {
  const { run, refuseLogins } = setUp(t);
  run("run", "BOX", "1-build", "--brief", "brief.md");
  refuseLogins(40);
  assert.match(run("wait", "BOX", "1-build").stdout, /1-build on BOX: done/);
  refuseLogins(1000);
  const lost = run("wait", "BOX", "1-build");
  assert.equal(lost.status, 1);
  assert.match(lost.stderr, /no answer from BOX/);
});

test("wait reports a job that died, check lists it, and clean removes it", (t) => {
  const { worker, run } = setUp(t);
  run("run", "BOX", "1-dead", "--brief", "brief.md");
  rmSync(`${worker}/.setup/jobs/1-dead/out`, { recursive: true });
  writeFileSync(`${worker}/.setup/jobs/1-dead/started.json`, JSON.stringify({ pid: 2 ** 22 + 1 }));
  const waited = run("wait", "BOX", "1-dead");
  assert.equal(waited.status, 1);
  assert.match(waited.stderr, /1-dead on BOX: died/);
  assert.match(run("check", "BOX").stdout, /BOX: \d+ cores[\s\S]*job 1-dead: died[\s\S]*app at \w+/);
  assert.equal(run("clean", "BOX", "1-dead").status, 0);
  assert.ok(!existsSync(`${worker}/.setup/jobs/1-dead`));
});

test("a slot whose holder's runner died goes to the next job", (t) => {
  const { worker, run } = setUp(t, { session: "box-session" });
  for (const job of ["1-dead", "2-b"]) run("run", "BOX", job, "--brief", "brief.md");
  const slot = (job, ...args) => spawnSync(process.execPath, [`${worker}/.setup/jobs/${job}/slot.mjs`, ...args], { encoding: "utf8", timeout: 8000 });
  assert.match(slot("2-b", "status").stdout, /stack 1: free/);
  assert.equal(slot("1-dead", "acquire", "stack").stdout.trim(), "1");
  writeFileSync(`${worker}/.setup/jobs/1-dead/started.json`, JSON.stringify({ pid: 2 ** 22 + 1 }));
  assert.match(slot("2-b", "status").stdout, /stack 1: 1-dead, which died/);
  const next = slot("2-b", "acquire", "stack");
  assert.equal(next.stdout.trim(), "1");
  assert.match(next.stderr, /1-dead died with stack 1. Remove what it left there first/);
});

test("a job passes over a slot that Windows is still deleting", (t) => {
  const { worker, run } = setUp(t, { session: "box-session", slots: { stack: 2 } });
  run("run", "BOX", "1-a", "--brief", "brief.md");
  const deleting = `${worker}/deleting.mjs`;
  writeFileSync(
    deleting,
    `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const { mkdirSync } = fs;
fs.mkdirSync = (folder, options) => {
  if (folder.endsWith("stack-1")) throw Object.assign(new Error("still being deleted"), { code: "EPERM" });
  return mkdirSync(folder, options);
};
syncBuiltinESMExports();
`,
  );
  const slot = [`${worker}/.setup/jobs/1-a/slot.mjs`, "acquire", "stack"];
  const { stdout, stderr } = spawnSync(process.execPath, ["--import", pathToFileURL(deleting).href, ...slot], { encoding: "utf8", timeout: 8000 });
  assert.equal(stdout, "2\n", stderr);
});

test("a job that holds a slot gets a spare one only while it is free and nobody waits", async (t) => {
  const { worker, run } = setUp(t, { session: "box-session", maxJobs: 3, slots: { stack: 2 } });
  for (const job of ["1-a", "2-b", "3-c"]) run("run", "BOX", job, "--brief", "brief.md");
  const slot = (job, ...args) => [`${worker}/.setup/jobs/${job}/slot.mjs`, ...args];
  const ask = (job, ...args) => {
    const { status, stdout } = spawnSync(process.execPath, slot(job, ...args), { encoding: "utf8", timeout: 8000 });
    return [status, stdout.trim()];
  };
  assert.deepEqual(ask("1-a", "acquire", "stack", "--spare"), [1, ""], "it holds none yet");
  assert.deepEqual(ask("1-a", "acquire", "stack"), [0, "1"]);
  assert.deepEqual(ask("1-a", "acquire", "stack", "--spare"), [0, "2"]);
  assert.deepEqual(ask("1-a", "acquire", "stack", "--spare"), [1, ""], "none is left");
  const waiting = spawn(process.execPath, slot("2-b", "acquire", "stack"));
  const ended = new Promise((resolve) => waiting.on("close", resolve));
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(ask("1-a", "release", "stack", "2"), [0, "released stack 2"]);
  assert.deepEqual(ask("1-a", "acquire", "stack", "--spare"), [1, ""], "another job waits for it");
  await ended;
  assert.deepEqual(ask("2-b", "release", "stack"), [0, "released stack 2"]);
  assert.deepEqual(ask("1-a", "acquire", "stack", "--spare"), [0, "2"]);
  assert.deepEqual(ask("1-a", "release", "stack"), [0, "released stack 1\nreleased stack 2"]);
  assert.deepEqual(ask("3-c", "acquire", "stack"), [0, "1"]);
});

test("slots go to one job at a time, in the order asked, and come back when the holder's job ends", async (t) => {
  const { worker, run } = setUp(t, { session: "box-session" });
  for (const job of ["1-a", "2-b"]) run("run", "BOX", job, "--brief", "brief.md");
  const slot = (job, ...args) => [`${worker}/.setup/jobs/${job}/slot.mjs`, ...args];
  assert.equal(spawnSync(process.execPath, slot("1-a", "acquire", "stack"), { encoding: "utf8" }).stdout.trim(), "1");
  assert.equal(spawnSync(process.execPath, slot("2-b", "release", "stack")).status, 1);
  const second = spawn(process.execPath, slot("2-b", "acquire", "stack"));
  let got = "";
  second.stdout.on("data", (data) => { got += data; });
  const ended = new Promise((resolve) => second.on("close", resolve));
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(got, "");
  assert.equal(spawnSync(process.execPath, [`${worker}/.setup/jobs/1-a/run-job.mjs`]).status, 0);
  await ended;
  assert.equal(got.trim(), "1");
  assert.equal(spawnSync(process.execPath, slot("2-b", "acquire", "other"), { encoding: "utf8" }).status, 2);
});

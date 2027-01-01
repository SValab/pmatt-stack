import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../machine.mjs", import.meta.url));
const FAKE_SSH = `import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
const [machineIsOff, dropsOnce, session] = ["off", "cut", "session.ps1"].map((name) => import.meta.dirname + "/" + name);
if (existsSync(machineIsOff)) process.exit(255);
const command = process.argv.at(-1).split(" ");
const inSession = existsSync(session) && command[1].endsWith("run-exec.mjs");
const [program, ...args] = inSession ? ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", session, String(process.pid), command[0], command.slice(1).join(" ")] : command;
const child = spawn(program, args, { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
setInterval(() => {
  if (!existsSync(machineIsOff) && !existsSync(dropsOnce)) return;
  rmSync(dropsOnce, { force: true });
  child.kill("SIGKILL");
  process.exit(255);
}, 50);
`;

const sh = (args, cwd) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
};
const setUp = (t, { leaseMs = 8000, ...change } = {}) => {
  const root = mkdtempSync(join(tmpdir(), "exec-")).replaceAll("\\", "/");
  const [lead, worker] = [`${root}/lead`, `${root}/worker`];
  const started = [];
  t.after(() => {
    for (const child of started) child.kill("SIGKILL");
    for (const jobs of [lead, worker].map((hub) => `${hub}/.setup/jobs`).filter(existsSync)) {
      for (const name of readdirSync(jobs).filter((entry) => entry.startsWith("exec-"))) {
        try {
          process.kill(JSON.parse(readFileSync(`${jobs}/${name}/started.json`, "utf8")).pid, "SIGKILL");
        } catch {}
      }
    }
    rmSync(root, { recursive: true, maxRetries: 20, retryDelay: 250 });
  });
  mkdirSync(`${lead}/docs/agents`, { recursive: true });
  mkdirSync(`${lead}/app`);
  mkdirSync(worker);
  writeFileSync(`${root}/ssh.mjs`, FAKE_SSH);
  const facts = {
    jobs: ".setup/jobs",
    repos: { app: { prepare: "echo ran >> prepared.txt", ...change.repo } },
    env: { STACK: "none" },
    priority: change.priority ?? ["LEAD", "RELAY", "BOX"],
    machines: { LEAD: { maxJobs: 1 }, BOX: { ssh: "box", hub: worker, maxJobs: 2, slots: { stack: 1 }, ...change.box }, RELAY: { ssh: "relay", hub: `${root}/relay`, maxJobs: 1, session: "relay-session" } },
  };
  writeFileSync(`${lead}/docs/agents/machines.md`, `# Machines\n\n\`\`\`json\n${JSON.stringify(facts, null, 1)}\n\`\`\`\n`);
  sh(["init", "-q", "-b", "main"], `${lead}/app`);
  sh(["config", "user.name", "t"], `${lead}/app`);
  sh(["config", "user.email", "t@example.com"], `${lead}/app`);
  writeFileSync(`${lead}/app/.gitignore`, "prepared.txt\n");
  sh(["add", "."], `${lead}/app`);
  sh(["commit", "-qm", "first"], `${lead}/app`);
  cpSync(`${lead}/app`, `${worker}/app`, { recursive: true });
  const env = { ...process.env, MULTI_MACHINE_SSH: JSON.stringify([process.execPath, `${root}/ssh.mjs`]), MULTI_MACHINE_RETRY_MS: "50", MULTI_MACHINE_LEASE_MS: String(leaseMs) };
  const machine = (args, cwd = `${lead}/app`, more = {}) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: { ...env, ...more } });
  const exec = (...args) => machine(["exec", ...args]);
  const start = (...args) => {
    const child = spawn(process.execPath, [script, "exec", ...args], { cwd: `${lead}/app`, env });
    started.push(child);
    const run = { child, stdout: "", stderr: "" };
    for (const stream of ["stdout", "stderr"]) child[stream].on("data", (data) => { run[stream] += data; });
    run.ended = new Promise((resolve) => child.on("close", (status) => resolve(status)));
    return run;
  };
  const commit = (file, text = file) => {
    writeFileSync(`${lead}/app/${file}`, text);
    sh(["add", "."], `${lead}/app`);
    sh(["commit", "-qm", file], `${lead}/app`);
  };
  return { root, lead, worker, machine, exec, start, commit };
};

test("exec runs the lead's last commit on the worker, and ends with the command's output and exit code", (t) => {
  const { worker, exec, commit } = setUp(t);
  commit("new.txt", "from the lead\n");
  const { status, stdout, stderr } = exec("BOX", "--", "tr -d '\\r' < new.txt; echo stack $STACK; basename $(pwd); exit 7");
  assert.equal(stdout, "from the lead\nstack none\nexec-1\n", stderr);
  assert.equal(status, 7);
  assert.match(stderr, /exec: on BOX the command ended with 7/);
  assert.deepEqual(readdirSync(`${worker}/.setup/jobs`), []);
});

test("a second run uses the same worktree, without what the first one left there", (t) => {
  const { exec, commit } = setUp(t);
  exec("BOX", "--", "echo x > left.txt; echo x > .gitignore; echo cached >> prepared.txt");
  commit("new.txt");
  assert.equal(exec("BOX", "--", "basename $(pwd); ls -A; tr -d '\\r' < .gitignore").stdout, "exec-1\n.git\n.gitignore\nnew.txt\nprepared.txt\nprepared.txt\n");
  assert.equal(exec("BOX", "--", "node", "-e", "console.log(process.argv[1])", "a 'b' $HOME").stdout, "a 'b' $HOME\n", "several arguments reach the command as they are");
});

test("prepare runs again only when a file it reads changed, or after a command that failed", (t) => {
  const { exec, commit } = setUp(t, { repo: { prepareReads: ["*.lock"] } });
  const prepared = (command = "true") => exec("BOX", "--", `grep -c ran prepared.txt; ${command}`).stdout.trim();
  commit("a.lock");
  assert.equal(prepared(), "1");
  commit("code.txt");
  assert.equal(prepared(), "1", "no lock file changed");
  commit("a.lock", "newer");
  assert.equal(prepared("exit 1"), "2", "the lock file changed");
  assert.equal(prepared(), "3", "the command before it failed, and may have left a half-done install");
});

test("without prepareReads, prepare runs for each new commit", (t) => {
  const { exec, commit } = setUp(t);
  const prepared = () => exec("BOX", "--", "grep -c ran prepared.txt").stdout.trim();
  assert.deepEqual([prepared(), prepared()], ["1", "1"]);
  commit("code.txt");
  assert.equal(prepared(), "2");
});

test("a commit that does not ignore what prepare makes still finds it, on each run", (t) => {
  const { exec, commit } = setUp(t, { repo: { prepare: "mkdir pkgs; echo made > pkgs/a", prepareReads: ["*.lock"] } });
  commit("a.lock");
  commit(".gitignore", "prepared.txt\npkgs/\n");
  const found = (from) => exec("BOX", "--from", from, "--", "cat pkgs/a").stdout;
  assert.deepEqual(["HEAD", "HEAD~1", "HEAD~1", "HEAD"].map(found), Array(4).fill("made\n"));
});

test("a commit that stopped tracking what prepare makes still finds it", (t) => {
  const { lead, exec, commit } = setUp(t, { repo: { prepare: "mkdir -p pkgs; echo made > pkgs/a", prepareReads: ["*.lock"] } });
  commit("a.lock");
  mkdirSync(`${lead}/app/pkgs`);
  commit("pkgs/a", "made\n");
  sh(["mv", "pkgs/a", "moved.txt"], `${lead}/app`);
  commit(".gitignore", "prepared.txt\npkgs/\n");
  const found = (from) => exec("BOX", "--from", from, "--", "cat pkgs/a").stdout;
  assert.deepEqual(["HEAD~1", "HEAD"].map(found), Array(2).fill("made\n"));
});

const until = async (condition, run) => {
  for (let tries = 0; tries < 400 && !condition(); tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(condition(), `${condition}\n${run?.stdout}\n${run?.stderr}`);
};
const holdUntil = (file) => `echo in $(basename $(pwd)); until [ -e "${file}" ]; do sleep 0.1; done`;

test("two runs at once use a worktree each, and count as jobs until they end", async (t) => {
  const { root, lead, exec, start, machine } = setUp(t);
  const runs = [start("BOX", "--", holdUntil(`${root}/go`)), start("BOX", "--", holdUntil(`${root}/go`))];
  await until(() => runs.every(({ stdout }) => stdout), runs[1]);
  assert.deepEqual(runs.map(({ stdout }) => stdout).sort(), ["in exec-1\n", "in exec-2\n"]);
  assert.equal(machine(["check", "BOX"], lead).stdout.match(/^  job exec-\w{7}\S*: running, last output 0 min ago$/gm)?.length, 2);
  assert.match(machine(["place", "27", "--lead", "none"], lead).stdout, /BOX gets none: it runs 2 of 2 jobs/);
  const third = exec("BOX", "--", "true");
  assert.equal(third.status, 125);
  assert.match(third.stderr, /exec: the command gave no result: BOX takes no job now: it runs 2 of 2 jobs/);
  writeFileSync(`${root}/go`, "");
  assert.deepEqual(await Promise.all(runs.map(({ ended }) => ended)), [0, 0]);
  assert.doesNotMatch(machine(["check", "BOX"], lead).stdout, /job exec/);
});

test("a run whose command gave no result ends with 125 and says why", (t) => {
  const { root, exec } = setUp(t);
  const refused = (args, reason) => {
    const { status, stdout, stderr } = exec(...args);
    assert.deepEqual([status, stdout], [125, ""], stderr);
    assert.match(stderr, new RegExp(`^exec: the command gave no result: ${reason}`, "m"));
  };
  refused(["RELAY", "--", "true"], "RELAY starts its jobs through a session");
  refused(["NOBODY", "--", "true"], "unknown machine NOBODY");
  refused(["--", "true"], "name a machine, or any");
  for (const args of [["true"], ["ls", "--", "true"], ["--", ""], ["--", " ", ""]]) refused(["BOX", ...args], "put the command after --");
  for (const option of ["--typo", "--branch", "--with"]) refused(["BOX", option, "main", "--", "true"], `Unknown option '${option}'`);
  for (const args of [["BOX", "--part", "a=true"], ["any", "--part", "a=true", "--", "true"], ["any", "--needs", "stack", "--part", "a=true"]]) refused(args, "--part goes with any");
  for (const part of ["true", "a=", "two words=true"]) refused(["any", "--part", part], "write a part as <name>=<command>");
  refused(["any", "--part", "a=true", "--part", "a=false"], "two parts have the same name");
  refused(["BOX", "--from", "gone", "--", "true"], "git rev-parse");
  writeFileSync(`${root}/off`, "");
  refused(["BOX", "--", "true"], "BOX takes no job now: no answer from BOX");
  rmSync(`${root}/off`);
  const { status, stderr } = exec("BOX", "--", "exit 125");
  assert.equal(status, 1, "a command that itself ends with 125 is a failed command");
  assert.match(stderr, /the command ended with 125/);
});

test("a failed prepare gives no result, and shows what prepare printed", (t) => {
  const { exec } = setUp(t, { repo: { prepare: "echo no such package; exit 3" } });
  const { status, stderr } = exec("BOX", "--", "true");
  assert.equal(status, 125);
  assert.match(stderr, /no result: prepare ended with 3: no such package/);
});

test("exec refuses uncommitted work, unless --from names the commit to run", (t) => {
  const { lead, exec, commit } = setUp(t);
  commit("new.txt", "committed");
  writeFileSync(`${lead}/app/new.txt`, "edited");
  writeFileSync(`${lead}/app/untracked.txt`, "x");
  const refused = exec("BOX", "--", "true");
  assert.equal(refused.status, 125);
  assert.match(refused.stderr, /has uncommitted work, which the run would leave out[^]*--from HEAD:\nM new.txt\n\?\? untracked.txt/);
  assert.equal(exec("BOX", "--from", "HEAD", "--", "cat new.txt; ls untracked.txt 2>/dev/null").stdout, "committed");
  assert.equal(exec("BOX", "--from", "HEAD~1", "--", "ls").stdout, "prepared.txt\n");
});

test("exec works from a worktree in any folder, and from the project folder with --repo", (t) => {
  const { root, lead, worker, machine, commit } = setUp(t);
  commit("new.txt");
  sh(["worktree", "add", "-q", "--detach", `${root}/elsewhere`, "HEAD~1"], `${lead}/app`);
  mkdirSync(`${root}/elsewhere/docs/agents`, { recursive: true });
  writeFileSync(`${root}/elsewhere/docs/agents/machines.md`, "a copy that git holds, which is not the project's");
  assert.equal(machine(["exec", "BOX", "--from", "HEAD", "--", "ls"], `${root}/elsewhere`).stdout, "prepared.txt\n");
  assert.equal(machine(["exec", "BOX", "--repo", "app", "--", "ls"], lead).stdout, "new.txt\nprepared.txt\n");
  assert.equal(machine(["exec", "BOX", "--", "ls"], lead).status, 125, "the project folder is no repo here");
  assert.ok(existsSync(`${worker}/.worktrees/app/exec-1/new.txt`));
});

test("exec from a git hook leaves the checkout of the hook alone, also when it runs on the lead", (t) => {
  const { root, lead, machine, commit } = setUp(t);
  commit("new.txt");
  writeFileSync(`${root}/off`, "");
  const fromHook = () => machine(["exec", "any", "--from", "HEAD~1", "--", "ls; echo in $GIT_DIR"], `${lead}/app`, { GIT_DIR: `${lead}/app/.git`, GIT_INDEX_FILE: `${lead}/app/.git/index` });
  const shown = [fromHook().stdout, fromHook().stdout];
  assert.equal(sh(["status", "--short", "--branch"], `${lead}/app`), "## main");
  assert.deepEqual(shown, Array(2).fill("prepared.txt\nin\n"));
});

test("a command that switches to a branch keeps its worktree as it left it, and the next run takes another", (t) => {
  const { worker, exec } = setUp(t);
  const tree = `${worker}/.worktrees/app/exec-1`;
  assert.equal(exec("BOX", "--", "git switch -q -c mine; echo not committed > work.txt").status, 0);
  const { status, stdout, stderr } = exec("BOX", "--", "basename $(pwd); ls");
  assert.deepEqual([status, stdout], [0, "exec-2\nprepared.txt\n"], stderr);
  assert.equal(readFileSync(`${tree}/work.txt`, "utf8"), "not committed\n");
  assert.equal(sh(["symbolic-ref", "--short", "HEAD"], tree), "mine");
});

test("a command goes on while the connection is down, and none of its output is lost or shown twice", async (t) => {
  const { root, start } = setUp(t, { leaseMs: 120_000 });
  const jobThatAllowsBreakaway = "0x2800";
  const inJob = readFileSync(new URL("../in-job.ps1", import.meta.url), "utf8");
  if (process.platform === "win32") writeFileSync(`${root}/session.ps1`, inJob.replace("0x2000", jobThatAllowsBreakaway).replace('"`"$Script`""', "$Script").replace(/^New-Item .*$/m, ""));
  const run = start("BOX", "--", `echo one; until [ -e "${root}/go" ]; do sleep 0.1; done; echo two; exit 4`);
  await until(() => run.stdout === "one\n", run);
  writeFileSync(`${root}/cut`, "");
  await until(() => /lost the connection to BOX/.test(run.stderr), run);
  writeFileSync(`${root}/go`, "");
  assert.equal(await run.ended, 4);
  assert.equal(run.stdout, "one\ntwo\n");
});

const beat = (root) => {
  writeFileSync(`${root}/beat.mjs`, `import { appendFileSync } from "node:fs"; setInterval(() => appendFileSync("${root}/beats", "1"), 100);`);
  return `sh -c 'exec sh -c "exec node ${root}/beat.mjs"'`;
};
const stopped = async (file) => {
  let [size, lastBeat] = [0, Date.now()];
  await until(() => {
    const now = statSync(file).size;
    if (now !== size) [size, lastBeat] = [now, Date.now()];
    return Date.now() - lastBeat > 2000;
  });
};

test("a machine that stays away ends the run, and the command there ends too", async (t) => {
  const { root, lead, start, machine } = setUp(t);
  const run = start("BOX", "--", beat(root));
  await until(() => existsSync(`${root}/beats`), run);
  writeFileSync(`${root}/off`, "");
  assert.equal(await run.ended, 125);
  assert.match(run.stderr, /no result: no answer from BOX for \d+ s. BOX ends the command itself/);
  rmSync(`${root}/off`);
  await until(() => !/job exec/.test(machine(["check", "BOX"], lead).stdout));
  await stopped(`${root}/beats`);
});

test("a command ends when its lead is killed", async (t) => {
  const { root, start } = setUp(t);
  const run = start("BOX", "--", beat(root));
  await until(() => existsSync(`${root}/beats`), run);
  run.child.kill("SIGKILL");
  await run.ended;
  const { size } = statSync(`${root}/beats`);
  await until(() => statSync(`${root}/beats`).size > size);
  await new Promise((resolve) => setTimeout(resolve, 9000));
  await stopped(`${root}/beats`);
});

test("a run whose process on the worker dies gives no result", async (t) => {
  const { root, worker, start } = setUp(t);
  const run = start("BOX", "--", beat(root));
  await until(() => existsSync(`${root}/beats`), run);
  const [name] = readdirSync(`${worker}/.setup/jobs`);
  process.kill(JSON.parse(readFileSync(`${worker}/.setup/jobs/${name}/started.json`, "utf8")).pid, "SIGKILL");
  assert.equal(await run.ended, 125);
  assert.match(run.stderr, /no result: the process that ran it on BOX died/);
  await stopped(`${root}/beats`);
});

test("--needs gives the command a slot of a shared resource, and takes it back at the end", async (t) => {
  const { root, lead, exec, start, machine } = setUp(t);
  const first = start("BOX", "--needs", "stack", "--", `echo slot $MULTI_MACHINE_SLOT; ${holdUntil(`${root}/go`)}; exit 3`);
  await until(() => /slot 1/.test(first.stdout), first);
  assert.match(machine(["check", "BOX"], lead).stdout, /slot stack-1: exec-/);
  assert.match(machine(["place", "27:stack", "28", "--lead", "none"], lead).stdout, /^27 -> waits$/m);
  const second = start("BOX", "--needs", "stack", "--", "echo slot $MULTI_MACHINE_SLOT");
  await new Promise((resolve) => setTimeout(resolve, 4000));
  assert.equal(second.stdout, "", "it waits for the slot");
  writeFileSync(`${root}/go`, "");
  assert.equal(await first.ended, 3);
  assert.equal(await second.ended, 0);
  assert.equal(second.stdout, "slot 1\n");
  const none = exec("BOX", "--needs", "printer", "--", "true");
  assert.equal(none.status, 125);
  assert.match(none.stderr, /BOX shares no printer/);
});

test("any takes the first worker in the priority that has room, and else runs on the lead's own machine", async (t) => {
  const { root, lead, exec, start, machine } = setUp(t, { box: { maxJobs: 1 } });
  const onWorker = start("any", "--", holdUntil(`${root}/go`));
  await until(() => onWorker.stdout, onWorker);
  assert.match(machine(["check", "BOX"], lead).stdout, /job exec-/);

  const onLead = start("any", "--", `pwd; cat prepared.txt; ${holdUntil(`${root}/go`)}; exit 6`);
  await until(() => /in exec-1/.test(onLead.stdout), onLead);
  assert.match(onLead.stdout, /lead\/\.worktrees\/app\/exec-1\nran\n/);
  assert.match(onLead.stderr, /exec: not on BOX: it runs 1 of 1 jobs/);
  assert.match(machine(["place", "27", "--lead", "none"], lead).stdout, /LEAD gets none: it runs 1 of 1 jobs \(exec-/);
  writeFileSync(`${root}/go`, "");
  assert.deepEqual([await onWorker.ended, await onLead.ended], [0, 6]);

  writeFileSync(`${root}/off`, "");
  assert.match(exec("any", "--", "pwd").stdout, /lead\/\.worktrees\/app\/exec-1\n$/);
  assert.deepEqual(readdirSync(`${lead}/.setup/jobs`), []);
});

test("any sends a command that needs a slot only to a machine with a free one", async (t) => {
  for (const priority of [["LEAD", "RELAY", "BOX"], "any"]) {
    const { root, exec, start } = setUp(t, { priority });
    const holder = start("any", "--needs", "stack", "--", holdUntil(`${root}/go`));
    await until(() => holder.stdout, holder);
    const { status, stderr } = exec("any", "--needs", "stack", "--", "true");
    assert.equal(status, 125);
    assert.match(stderr, /not on BOX: each of its stack slots is taken[^]*no result: LEAD shares no stack/);
    writeFileSync(`${root}/go`, "");
    assert.equal(await holder.ended, 0);
  }
});

test("parts run at the same time on the machines with the fewest parts, and each part shows its output in one piece", (t) => {
  const { root, exec } = setUp(t);
  const names = ["a", "b", "c"];
  const waitForAll = names.map((name) => `until [ -e ${root}/${name} ]; do sleep 0.1; done`).join("; ");
  const { status, stdout, stderr } = exec("any", ...names.flatMap((name) => ["--part", `${name}=echo ${name} one; touch ${root}/${name}; ${waitForAll}; echo ${name} two; pwd`]));
  assert.equal(status, 0, stderr);
  const shown = Object.fromEntries([...stdout.matchAll(/^== (\w) on (\w+)\n(\w) one\n\3 two\n.*\/(lead|worker)\/\.worktrees\/app\/exec-\d\n/gm)].map(([, part, machine, , hub]) => [part, [machine, hub]]));
  assert.deepEqual(shown, { a: ["BOX", "worker"], b: ["LEAD", "lead"], c: ["BOX", "worker"] }, stdout);
});

test("while the lead has no room, the parts still spread over the workers", (t) => {
  const { root, lead, worker, exec } = setUp(t, { box: { maxJobs: 4 } });
  cpSync(worker, `${root}/second`, { recursive: true });
  const file = `${lead}/docs/agents/machines.md`;
  const facts = JSON.parse(readFileSync(file, "utf8").split("```json")[1].split("```")[0]);
  facts.machines.LEAD.maxJobs = 0;
  facts.machines.SECOND = { ...facts.machines.BOX, hub: `${root}/second` };
  facts.priority.push("SECOND");
  writeFileSync(file, `\`\`\`json\n${JSON.stringify(facts)}\n\`\`\`\n`);
  const { status, stderr } = exec("any", ...["a", "b", "c", "d"].flatMap((name) => ["--part", `${name}=true`]));
  assert.equal(status, 0, stderr);
  assert.deepEqual([...stderr.matchAll(/runs (\w) of \w+ on (\w+)/g)].map(([, part, machine]) => `${part} ${machine}`), ["a BOX", "b SECOND", "c BOX", "d SECOND"]);
});

test("a part that failed decides the exit code, before a part that gave no result", (t) => {
  const { exec } = setUp(t, { repo: { prepare: "case $PWD in */worker/*) exit 3;; esac" } });
  const onWorkerWithoutResult = ["--part", "lost=true"];
  const onLead = (command) => exec("any", ...onWorkerWithoutResult, "--part", `checks=${command}`);
  const failed = onLead("echo broken; exit 7");
  assert.equal(failed.status, 7);
  assert.match(failed.stdout, /^== checks on LEAD\nbroken$/m);
  assert.match(failed.stderr, /lost on BOX gave no result: prepare ended with 3[^]*checks on LEAD ended with 7/);
  assert.equal(onLead("true").status, 125);
});

test("a machine at its Claude usage limit still runs a command", (t) => {
  const { lead, worker, exec, machine } = setUp(t);
  const job = `${worker}/.setup/jobs/1-build`;
  mkdirSync(job, { recursive: true });
  for (const [file, holds] of Object.entries({ job: { name: "1-build" }, started: { pid: process.pid }, limit: { until: Date.now() + 3_600_000 } })) writeFileSync(`${job}/${file}.json`, JSON.stringify(holds));
  assert.match(machine(["place", "27", "--lead", "none"], lead).stdout, /BOX gets none: 1-build is at the usage limit/);
  assert.equal(exec("BOX", "--", "echo ran").stdout, "ran\n");
  rmSync(job, { recursive: true });
});

const twoDaysAgo = new Date(Date.now() - 48 * 3_600_000);

test("a folder that a cut transfer left without its heard file blocks nothing, and is deleted when it is old", (t) => {
  const { lead, worker, exec, machine } = setUp(t, { box: { maxJobs: 1 } });
  const half = `${worker}/.setup/jobs/exec-half`;
  mkdirSync(half, { recursive: true });
  writeFileSync(`${half}/job.json`, JSON.stringify({ leaseMs: 8000 }));
  assert.match(machine(["check", "BOX"], lead).stdout, /^ {2}job exec-half: died/m);
  assert.equal(exec("BOX", "--", "echo ran").stdout, "ran\n");
  assert.ok(existsSync(half), "it is new, so its transfer may still run");
  utimesSync(half, twoDaysAgo, twoDaysAgo);
  exec("BOX", "--", "true");
  assert.ok(!existsSync(half));
});

test("a run deletes what older runs left there after their lead or their machine went down", (t) => {
  const { worker, exec } = setUp(t);
  const jobs = `${worker}/.setup/jobs`;
  for (const name of ["exec-old", "exec-new", "1-build"]) {
    mkdirSync(`${jobs}/${name}`, { recursive: true });
    writeFileSync(`${jobs}/${name}/heard`, "");
    if (name !== "exec-new") utimesSync(`${jobs}/${name}/heard`, twoDaysAgo, twoDaysAgo);
  }
  assert.equal(exec("BOX", "--", "true").status, 0);
  assert.deepEqual(readdirSync(jobs).sort(), ["1-build", "exec-new"]);
});

test("a run passes beside an old folder that a process still holds, and a later run deletes it", async (t) => {
  const { worker, exec } = setUp(t);
  const held = `${worker}/.setup/jobs/exec-held`;
  mkdirSync(`${held}/out`, { recursive: true });
  utimesSync(held, twoDaysAgo, twoDaysAgo);
  const holder = spawn(process.execPath, ["-e", "console.log(1); setTimeout(() => {}, 20_000)"], { cwd: `${held}/out` });
  await once(holder.stdout, "data");
  assert.equal(exec("BOX", "--", "true").status, 0);
  holder.kill();
  await once(holder, "close");
  if (existsSync(held)) utimesSync(held, twoDaysAgo, twoDaysAgo);
  exec("BOX", "--", "true");
  assert.ok(!existsSync(held));
});

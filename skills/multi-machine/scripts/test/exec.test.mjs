import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../machine.mjs", import.meta.url));
// The files "off" and "cut" beside it stand for a machine that is off and for a connection that drops once.
const FAKE_SSH = `import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
const [off, cut] = ["off", "cut"].map((name) => import.meta.dirname + "/" + name);
if (existsSync(off)) process.exit(255);
const child = spawn(process.argv.at(-1), { shell: true, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
setInterval(() => {
  if (!existsSync(off) && !existsSync(cut)) return;
  rmSync(cut, { force: true });
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGKILL");
  process.exit(255);
}, 50);
`;

const sh = (args, cwd) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
};
const setUp = (t, change = {}) => {
  const root = mkdtempSync(join(tmpdir(), "exec-")).replaceAll("\\", "/");
  t.after(() => rmSync(root, { recursive: true, maxRetries: 20, retryDelay: 250 }));
  const [lead, worker] = [`${root}/lead`, `${root}/worker`];
  mkdirSync(`${lead}/docs/agents`, { recursive: true });
  mkdirSync(`${lead}/app`);
  mkdirSync(worker);
  writeFileSync(`${root}/ssh.mjs`, FAKE_SSH);
  const facts = {
    jobs: ".setup/jobs",
    repos: { app: { prepare: "echo ran >> prepared.txt", ...change.repo } },
    env: { STACK: "none" },
    priority: ["LEAD", "RELAY", "BOX"],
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
  const env = { ...process.env, MULTI_MACHINE_SSH: JSON.stringify([process.execPath, `${root}/ssh.mjs`]), MULTI_MACHINE_RETRY_MS: "50", MULTI_MACHINE_LEASE_MS: "8000" };
  const machine = (args, cwd = `${lead}/app`) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env });
  const exec = (...args) => machine(["exec", ...args]);
  const start = (...args) => {
    const child = spawn(process.execPath, [script, "exec", ...args], { cwd: `${lead}/app`, env });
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

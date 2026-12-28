import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../heavy-gate.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "heavy-gate-"));

const hold = join(root, "hold.mjs");
writeFileSync(
  hold,
  `import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
writeFileSync(join(dir, "started-" + process.pid), "");
setInterval(() => existsSync(join(dir, "release")) && process.exit(0), 50);
`,
);

const machine = () => {
  const temp = mkdtempSync(join(root, "machine-"));
  return { registry: join(temp, "pmatt-heavy-gate"), env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, HEAVY_GATE_CORES: "4" } };
};
const startGate = (env, ...args) => {
  const child = spawn(process.execPath, [script, ...args], { env, encoding: "utf8" });
  const run = { stderr: "", kill: () => child.kill() };
  child.stderr.on("data", (chunk) => (run.stderr += chunk));
  run.done = new Promise((resolve) => child.on("exit", (status) => resolve(status)));
  return run;
};
const until = async (condition, what) => {
  const deadline = Date.now() + 15000;
  while (!condition()) {
    assert.ok(Date.now() < deadline, `timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};
const startedIn = (dir) => readdirSync(dir).filter((file) => file.startsWith("started-")).length;

test("a call gets its turn while another process makes and deletes the lock without a pause", async () => {
  const { env, registry } = machine();
  mkdirSync(registry);
  const start = (name, ...lines) => {
    writeFileSync(join(root, name), lines.join("\n"));
    return spawn(process.execPath, [join(root, name), join(registry, "lock")], { env });
  };
  const hammer = start(
    "hammer.mjs",
    'import { mkdirSync, rmdirSync } from "node:fs";',
    "for (;;) try { mkdirSync(process.argv[2]); rmdirSync(process.argv[2]); } catch {}",
  );
  try {
    const taker = start(
      "take-often.mjs",
      `import { takeSlot } from ${JSON.stringify(new URL("../heavy-gate.mjs", import.meta.url).href)};`,
      "for (let turn = 0; turn < 100; turn += 1) (await takeSlot({ cores: 1 }))();",
    );
    let stderr = "";
    taker.stderr.on("data", (chunk) => (stderr += chunk));
    const status = await new Promise((resolve) => taker.on("exit", resolve));
    assert.equal(status, 0, stderr.slice(-600));
  } finally {
    hammer.kill();
  }
});

test("a call that has waited for the lock for long still waits while Windows deletes the lock", () => {
  const { env, registry } = machine();
  mkdirSync(join(registry, "lock"), { recursive: true });
  const taker = join(root, "take-late.mjs");
  writeFileSync(
    taker,
    `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const { mkdirSync } = fs;
const start = Date.now();
let clock = start;
Date.now = () => clock;
let tries = 0;
fs.mkdirSync = (folder, options) => {
  if (!String(folder).endsWith("lock")) return mkdirSync(folder, options);
  tries += 1;
  if (tries === 2) clock = start + 60000;
  if (tries === 3) throw Object.assign(new Error("still being deleted"), { code: "EPERM" });
  return mkdirSync(folder, options);
};
syncBuiltinESMExports();
const { takeSlot } = await import(${JSON.stringify(new URL("../heavy-gate.mjs", import.meta.url).href)});
await takeSlot({ cores: 1 });
console.log("took a slot after " + tries + " tries");
`,
  );
  const { stdout, stderr } = spawnSync(process.execPath, [taker], { env, encoding: "utf8" });
  assert.equal(stdout, "took a slot after 4 tries\n", stderr);
});

test("runs go at once while their cores fit the budget, and the next run waits until cores free", async () => {
  const { env, registry } = machine();
  const dir = mkdtempSync(join(root, "runs-"));
  const runs = [1, 2].map(() => startGate(env, "--cores", "2", "--", process.execPath, hold, dir));
  try {
    await until(() => startedIn(dir) === 2, "two runs");
    runs.push(startGate(env, "--cores", "1", "--", process.execPath, hold, dir));
    await until(() => /busy, waiting|took/.test(runs[2].stderr), "the third run to wait or take");
    assert.match(runs[2].stderr, /busy, waiting/);
    assert.equal(startedIn(dir), 2);
  } finally {
    writeFileSync(join(dir, "release"), "");
  }
  assert.deepEqual(await Promise.all(runs.map((run) => run.done)), [0, 0, 0]);
  assert.equal(startedIn(dir), 3);
  assert.deepEqual(readdirSync(registry), []);
});

test("a later run that fits the free cores starts ahead of a waiting run, until that run has waited the backfill window", async (t) => {
  for (const [name, backfillMinutes, smallRun, started] of [
    ["inside the window, it backfills", "10", /took 1 of 4 cores/, 2],
    ["past the window, it waits its turn", "0", /busy, waiting/, 1],
  ]) {
    await t.test(name, async () => {
      const { env } = machine();
      const gateEnv = { ...env, HEAVY_GATE_BACKFILL_MINUTES: backfillMinutes };
      const dir = mkdtempSync(join(root, "runs-"));
      const holder = startGate(gateEnv, "--cores", "3", "--", process.execPath, hold, dir);
      const waiters = [];
      try {
        await until(() => startedIn(dir) === 1, "the holder");
        waiters.push(startGate(gateEnv, "--cores", "4", "--", process.execPath, hold, dir));
        await until(() => /busy, waiting/.test(waiters[0].stderr), "the big run to wait");
        waiters.push(startGate(gateEnv, "--cores", "1", "--", process.execPath, hold, dir));
        await until(() => /busy, waiting|took/.test(waiters[1].stderr), "the small run to wait or take");
        assert.match(waiters[1].stderr, smallRun);
        await until(() => startedIn(dir) === started, `${started} runs started`);
      } finally {
        waiters.forEach((run) => run.kill());
        writeFileSync(join(dir, "release"), "");
      }
      await Promise.all(waiters.map((run) => run.done));
      assert.equal(await holder.done, 0);
    });
  }
});

test("a run takes the cores it asks for, half the HEAVY_GATE_CORES budget by default, and at most the budget", async (t) => {
  for (const [name, args, took] of [
    ["no request", [], "took 2 of 4 cores"],
    ["a request", ["--cores", "3"], "took 3 of 4 cores"],
    ["a request above the budget", ["--cores", "9"], "took 4 of 4 cores"],
    ["the old --name and --slots form", ["--name", "int", "--slots", "2"], "took 2 of 4 cores"],
    ["an exclusive run", ["--exclusive"], "took 4 of 4 cores"],
  ]) {
    await t.test(name, () => {
      const { env } = machine();
      const result = spawnSync(process.execPath, [script, ...args, "--", process.execPath, "-e", ""], { env, encoding: "utf8", timeout: 15000 });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stderr, new RegExp(took));
    });
  }
});

test("a run that outlives --timeout is killed with its child processes, frees its cores, and exits 124", async () => {
  const { env, registry } = machine();
  const dir = mkdtempSync(join(root, "hang-"));
  const parent = join(root, "spawns-a-holder.mjs");
  writeFileSync(
    parent,
    `import { spawn } from "node:child_process";
spawn(process.execPath, [${JSON.stringify(hold)}, process.argv[2]], { stdio: "ignore" });
setInterval(() => {}, 1000);
`,
  );
  const run = startGate(env, "--timeout", "0.02", "--", process.execPath, parent, dir);
  assert.equal(await run.done, 124, run.stderr);
  assert.match(run.stderr, /heavy-gate: killed after 0\.02 min/);
  assert.deepEqual(readdirSync(registry), []);
  const holderPid = Number(readdirSync(dir).find((file) => file.startsWith("started-")).slice("started-".length));
  await until(() => {
    try {
      process.kill(holderPid, 0);
      return false;
    } catch {
      return true;
    }
  }, "the grandchild to die");
});

test("an abandoned run or waiter is taken back, and the command's exit code passes through", async (t) => {
  const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;
  const sevenHoursAgo = Date.now() - 7 * 60 * 60 * 1000;
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
  for (const [name, file, pid, started, touched] of [
    ["a run whose pid is dead", `run-${deadPid}-1-x`, deadPid, Date.now(), new Date()],
    ["a run older than six hours", `run-${process.pid}-1-x`, process.pid, sevenHoursAgo, new Date()],
    ["a waiter whose pid is dead", `wait-1-${deadPid}-x`, deadPid, 1, new Date()],
    ["a waiter that stopped polling a minute ago", `wait-1-${process.pid}-x`, process.pid, 1, twoMinutesAgo],
  ]) {
    await t.test(name, () => {
      const { env, registry } = machine();
      mkdirSync(registry);
      writeFileSync(join(registry, file), JSON.stringify({ pid, started, cores: 4, label: "node old" }));
      utimesSync(join(registry, file), touched, touched);
      const result = spawnSync(process.execPath, [script, "--", process.execPath, "-e", "process.exit(7)"], {
        env,
        encoding: "utf8",
        timeout: 15000,
      });
      assert.equal(result.status, 7, result.stderr);
      assert.match(result.stderr, /took 2 of 4 cores after 0 s/);
      assert.deepEqual(readdirSync(registry), []);
    });
  }
});

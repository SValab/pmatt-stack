import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../heavy-gate.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "heavy-gate-"));
const env = { ...process.env, TEMP: root, TMP: root, TMPDIR: root };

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

const startGate = (...args) => {
  const child = spawn(process.execPath, [script, ...args], { env, encoding: "utf8" });
  const run = { stderr: "" };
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

test("two runs go at once, and a third waits until a slot frees", async () => {
  const dir = mkdtempSync(join(root, "runs-"));
  const started = () => readdirSync(dir).filter((file) => file.startsWith("started-")).length;
  const runs = [1, 2, 3].map(() => startGate("--name", "three", "--", process.execPath, hold, dir));
  try {
    await until(() => started() === 2 && runs.some((run) => /busy, waiting/.test(run.stderr)), "two runs and one waiter");
    assert.equal(started(), 2);
  } finally {
    writeFileSync(join(dir, "release"), "");
  }
  assert.deepEqual(await Promise.all(runs.map((run) => run.done)), [0, 0, 0]);
  assert.equal(started(), 3);
  assert.deepEqual(readdirSync(join(root, "three-gate")), []);
});

test("a slot whose pid is dead is taken back, and the command's exit code passes through", () => {
  const gate = join(root, "dead-gate");
  mkdirSync(gate);
  const deadPid = spawnSync(process.execPath, ["-e", ""]).pid;
  writeFileSync(join(gate, "slot-0"), `${deadPid} ${Date.now()} node old`);
  const result = spawnSync(process.execPath, [script, "--name", "dead", "--slots", "1", "--", process.execPath, "-e", "process.exit(7)"], {
    env,
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(result.status, 7, result.stderr);
  assert.match(result.stderr, /took .*slot-0 after 0 s/);
  assert.equal(existsSync(join(gate, "slot-0")), false);
});

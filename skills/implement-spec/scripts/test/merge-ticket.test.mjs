import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../merge-ticket.mjs", import.meta.url));

const root = mkdtempSync(join(tmpdir(), "merge-ticket-"));
const emptyConfig = join(root, "gitconfig");
writeFileSync(emptyConfig, "");
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: emptyConfig,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
  TEMP: root,
  TMP: root,
  TMPDIR: root,
  HEAVY_GATE_CORES: "4",
};
const passSuite = join(root, "pass.mjs");
const failSuite = join(root, "fail.mjs");
writeFileSync(passSuite, "console.log('suite ran');\n");
writeFileSync(failSuite, "process.exit(1);\n");
const markerSuite = join(root, "marker.mjs");
writeFileSync(markerSuite, `import { existsSync } from "node:fs";\nprocess.exit(existsSync("broken.txt") ? 1 : 0);\n`);

const git = (cwd, ...args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
};
const commit = (cwd, file, text) => {
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", file);
  git(cwd, "commit", "-q", "-m", `write ${file}`);
  return git(cwd, "rev-parse", "HEAD");
};
const run = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env });

const LOG = (facts) => `# Run log: demo

## Facts

${facts}

## Merges

| Ticket | Branch | Kind | Sha | Suite | Minutes |
|---|---|---|---|---|---|
`;

const setup = ({ suite = passSuite, remote = true, tickets = 1, facts = "" } = {}) => {
  const dir = mkdtempSync(join(root, "case-"));
  const repo = join(dir, "repo");
  const bare = join(dir, "remote.git");
  git(dir, "init", "-q", "-b", "int", repo);
  commit(repo, "a.txt", "a\n");
  git(dir, "init", "-q", "--bare", bare);
  git(repo, "remote", "add", "origin", bare);
  git(repo, "push", "-q", "origin", "int");
  const ids = Array.from({ length: tickets }, (_, i) => String(i + 1).padStart(2, "0"));
  const worktrees = ids.map((id) => {
    const worktree = join(dir, `wt-${id}`);
    git(repo, "worktree", "add", "-q", "-b", `int-${id}-x`, worktree, "int");
    return worktree;
  });
  const runLog = join(dir, "run-log.md");
  writeFileSync(runLog, LOG(`- Remote: ${remote ? "origin" : "none"}\n- Suite command: \`node "${suite}"\`${facts}`));
  const batch = ids.flatMap((id, i) => [id, `int-${id}-x`, worktrees[i]]);
  return { dir, repo, bare, worktree: worktrees[0], worktrees, batch, runLog };
};
const mergesRows = (runLog) =>
  readFileSync(runLog, "utf8")
    .split("\n")
    .filter((line) => /^\| \d\d \|/.test(line))
    .map((row) => row.replace(/ \d+\.\d \|$/, " <minutes> |"));

test("a fast-forward whose tree passed skips the suite, records, pushes, and removes the worktree", () => {
  const { repo, bare, worktree, runLog } = setup({ suite: failSuite });
  const tip = commit(worktree, "b.txt", "b\n");
  const merged = run(repo, "merge", "int-01-x");
  assert.equal(merged.status, 0, merged.stderr);
  assert.match(merged.stdout, /fast-forward/);
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree, "--passed", tip.slice(0, 9));
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  assert.equal(finished.stdout.trim().split("\n").length, 1);
  assert.deepEqual(mergesRows(runLog), [`| 01 | int-01-x | fast-forward | ${tip.slice(0, 7)} | skipped (passed at ${tip.slice(0, 7)}) | 0 |`]);
  assert.equal(git(bare, "rev-parse", "int"), tip);
  assert.equal(existsSync(worktree), false);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/int-01-x"], { cwd: repo, env }).status, 1);
});

test("a merge commit runs the suite once, logs its output, and records its minutes", () => {
  const { dir, repo, bare, worktree, runLog } = setup({ remote: false, facts: "\n- Suite cores: 3" });
  const tip = commit(worktree, "b.txt", "b\n");
  commit(repo, "c.txt", "c\n");
  const before = git(bare, "rev-parse", "int");
  assert.match(run(repo, "merge", "int-01-x").stdout, /merge commit/);
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree, "--passed", tip);
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  assert.match(finished.stdout, /suite pass in \d+\.\d min; no remote/);
  const head = git(repo, "rev-parse", "--short=7", "HEAD");
  assert.deepEqual(mergesRows(runLog), [`| 01 | int-01-x | merge | ${head} | pass | <minutes> |`]);
  assert.equal(readFileSync(join(dir, "suite-logs", `01-${head}.log`), "utf8").trim(), "suite ran");
  assert.match(finished.stderr, /heavy-gate: took 3 of 4 cores/);
  assert.deepEqual(readdirSync(join(root, "pmatt-heavy-gate")), []);
  assert.equal(git(bare, "rev-parse", "int"), before);
});

test("an exclusive suite takes the whole gate, and a suite past its timeout is recorded as a timed-out failure", async (t) => {
  const hangSuite = join(root, "hang.mjs");
  writeFileSync(hangSuite, "setInterval(() => {}, 1000);\n");
  for (const [name, suite, facts, stderr, row] of [
    ["exclusive", passSuite, "\n- Suite cores: exclusive", /heavy-gate: took 4 of 4 cores/, /\| pass \|/],
    ["timeout", hangSuite, "\n- Suite timeout: 0.02", /heavy-gate: killed after 0\.02 min/, /\| fail \(timed out after 0\.02 min\) \|/],
  ]) {
    await t.test(name, () => {
      const { repo, worktree, runLog } = setup({ suite, remote: false, facts });
      commit(worktree, "b.txt", "b\n");
      commit(repo, "c.txt", "c\n");
      run(repo, "merge", "int-01-x");
      const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
      assert.match(finished.stderr, stderr, finished.stdout + finished.stderr);
      assert.match(mergesRows(runLog)[0], row);
      assert.deepEqual(readdirSync(join(root, "pmatt-heavy-gate")), []);
    });
  }
});

test("a batch whose suite passes runs it once at the last merge, records every ticket, and pushes once", () => {
  const { dir, repo, bare, worktrees, batch, runLog } = setup({ tickets: 3 });
  git(bare, "config", "core.logAllRefUpdates", "true");
  worktrees.forEach((worktree, i) => commit(worktree, `t${i + 1}.txt`, "t\n"));
  assert.equal(run(repo, "merge", "int-01-x", "int-02-x", "int-03-x").status, 0);
  const finished = run(repo, "finish", runLog, ...batch);
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  const [last, second, first] = git(repo, "log", "--first-parent", "--format=%H", "-n", "3").split("\n").map((sha) => sha.slice(0, 7));
  assert.deepEqual(mergesRows(runLog), [
    `| 01 | int-01-x | fast-forward | ${first} | pass (batch ${last}) | 0 |`,
    `| 02 | int-02-x | merge | ${second} | pass (batch ${last}) | 0 |`,
    `| 03 | int-03-x | merge | ${last} | pass | <minutes> |`,
  ]);
  assert.deepEqual(readdirSync(join(dir, "suite-logs")), [`03-${last}.log`]);
  assert.equal(git(bare, "rev-parse", "int"), git(repo, "rev-parse", "HEAD"));
  assert.equal(git(bare, "reflog", "show", "--format=%H", "int").split("\n").length, 1);
  assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [false, false, false]);
  assert.deepEqual(finished.stdout.trim().split("\n").map((line) => line.split(" ", 1)[0]), ["01", "02", "03"]);
});

test("a failing batch is bisected to the merge that broke the suite, and the branch is reset to just before it", async (t) => {
  for (const [name, breaker] of [
    ["the second ticket breaks it", 2],
    ["the first ticket, a fast-forward, breaks it", 1],
  ]) {
    await t.test(name, () => {
      const { dir, repo, bare, worktrees, batch, runLog } = setup({ suite: markerSuite, tickets: 3 });
      const base = git(repo, "rev-parse", "HEAD");
      worktrees.forEach((worktree, i) => commit(worktree, i + 1 === breaker ? "broken.txt" : `t${i + 1}.txt`, "t\n"));
      assert.equal(run(repo, "merge", "int-01-x", "int-02-x", "int-03-x").status, 0);
      const merges = git(repo, "log", "--first-parent", "--format=%H", "-n", "3").split("\n").reverse();
      const [m1, m2, m3] = merges.map((sha) => sha.slice(0, 7));
      const finished = run(repo, "finish", runLog, ...batch);
      assert.equal(finished.status, 1, finished.stdout + finished.stderr);
      const target = breaker === 1 ? base : merges[0];
      assert.equal(git(repo, "symbolic-ref", "--short", "HEAD"), "int");
      assert.equal(git(repo, "rev-parse", "HEAD"), target);
      assert.equal(git(bare, "rev-parse", "int"), target);
      assert.deepEqual(mergesRows(runLog), breaker === 1 ? [] : [`| 01 | int-01-x | fast-forward | ${m1} | pass | <minutes> |`]);
      assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [breaker === 1, true, true]);
      assert.deepEqual(readdirSync(join(dir, "suite-logs")), breaker === 1 ? [`01-${m1}.log`, `03-${m3}.log`] : [`01-${m1}.log`, `02-${m2}.log`, `03-${m3}.log`]);
      const lines = finished.stdout.trim().split("\n");
      assert.deepEqual(lines.map((line) => line.split(" ", 1)[0]), ["01", "02", "03"]);
      const culpritLog = join(dir, "suite-logs", `0${breaker}-${[m1, m2][breaker - 1]}.log`);
      assert.ok(lines[breaker - 1].includes(`log ${culpritLog}; broke the suite; int reset to ${target.slice(0, 7)}`), lines[breaker - 1]);
      for (const line of lines.slice(breaker)) assert.match(line, new RegExp(`int reset to ${target.slice(0, 7)}, merge it again$`));
    });
  }
});

test("a suite that gave no result, at the last merge or during the bisection, records, pushes, and resets nothing", async (t) => {
  const lostSuite = join(root, "lost.mjs");
  writeFileSync(lostSuite, `import { spawnSync } from "node:child_process";
const onBranch = spawnSync("git", ["symbolic-ref", "-q", "HEAD"]).status === 0;
console.log("exec: the command gave no result: no answer from WORKER");
process.exit(onBranch && process.argv[2] === "fails-first" ? 1 : 125);
`);
  for (const [name, argument, logs] of [["at the last merge", "", 1], ["during the bisection", " fails-first", 2]]) {
    await t.test(name, () => {
      const { dir, repo, bare, worktrees, batch, runLog } = setup({ tickets: 3 });
      writeFileSync(runLog, LOG(`- Remote: origin\n- Suite command: node "${lostSuite}"${argument}`));
      worktrees.forEach((worktree, i) => commit(worktree, `t${i + 1}.txt`, "t\n"));
      run(repo, "merge", "int-01-x", "int-02-x", "int-03-x");
      const [head, pushed] = [git(repo, "rev-parse", "HEAD"), git(bare, "rev-parse", "int")];
      const finished = run(repo, "finish", runLog, ...batch);
      assert.equal(finished.status, 1);
      assert.match(finished.stderr, /The suite gave no result \(exit 125\), so nothing was recorded or pushed\. Run finish again\. Log .*:\nexec: the command gave no result: no answer from WORKER/);
      assert.deepEqual([git(repo, "symbolic-ref", "--short", "HEAD"), git(repo, "rev-parse", "HEAD"), git(bare, "rev-parse", "int")], ["int", head, pushed]);
      assert.deepEqual(mergesRows(runLog), []);
      assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [true, true, true]);
      assert.equal(readdirSync(join(dir, "suite-logs")).length, logs);
    });
  }
});

test("a commit that lands while finish runs stays on the branch, and finish records and pushes nothing", async (t) => {
  const lateCommit = join(root, "late.mjs");
  writeFileSync(lateCommit, `import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
writeFileSync("late.txt", "x");
for (const args of [["add", "late.txt"], ["commit", "-qm", "late"]]) spawnSync("git", args);
if (process.argv[2] === "sync") writeFileSync("a.txt", "moved sync commit");
process.exit(process.argv[2] === "fail" ? 1 : 0);
`);
  for (const [name, suite, confirm, again] of [
    ["beside a suite that passes", `node "${lateCommit}"`, "none", / with --passed [0-9a-f]{7}\.$/],
    ["beside a suite that fails", `node "${lateCommit}" fail`, "none", /run finish again\.$/],
    ["beside a confirm command that moves nothing", `node "${passSuite}"`, `node "${lateCommit}"`, / with --passed [0-9a-f]{7}\.$/],
    ["beside a confirm command that moves a sync commit", `node "${passSuite}"`, `node "${lateCommit}" sync`, / with --passed [0-9a-f]{7}\.$/],
  ]) {
    await t.test(name, () => {
      const { repo, bare, worktrees, batch, runLog } = setup({ tickets: 2 });
      writeFileSync(runLog, LOG(`- Remote: origin\n- Suite command: ${suite}\n- Confirm command: ${confirm}`));
      worktrees.forEach((worktree, i) => commit(worktree, `t${i + 1}.txt`, "t\n"));
      run(repo, "merge", "int-01-x", "int-02-x");
      const [tested, pushed] = [git(repo, "rev-parse", "--short=7", "HEAD"), git(bare, "rev-parse", "int")];
      const finished = run(repo, "finish", runLog, ...batch);
      assert.equal(git(bare, "rev-parse", "int"), pushed);
      assert.deepEqual(mergesRows(runLog), []);
      assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [true, true]);
      const late = git(repo, "log", "--format=%h", "--abbrev=7", "--grep=^late$", "int");
      assert.equal(finished.status, 1);
      assert.match(finished.stderr, new RegExp(`HEAD moved from ${tested} to ${late} while finish ran, so nothing was recorded or pushed\\.`));
      assert.match(finished.stderr.trim(), again);
    });
  }
});

test("a commit that lands during the bisection is kept, and finish records, pushes, and resets nothing", async (t) => {
  const suite = join(root, "late-in-bisection.mjs");
  writeFileSync(suite, `import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
const git = (...args) => spawnSync("git", args);
if (git("symbolic-ref", "-q", "HEAD").status === 0) process.exit(1);
if (process.argv[2] === "here") git("commit", "-q", "--allow-empty", "-m", "late");
else if (!existsSync("../other")) {
  git("worktree", "add", "-q", "../other", "int");
  git("-C", "../other", "commit", "-q", "--allow-empty", "-m", "late");
  git("-C", "../other", "checkout", "-q", "--detach");
}
`);
  for (const [name, where, from, onBranch, advice] of [
    ["in the main checkout", "here", 1, false, (late) => `No branch holds ${late}: keep it with "git branch <name> ${late}", run finish again, and then cherry-pick it.`],
    ["on the branch, from another worktree", "elsewhere", 3, true, () => "Take the newer commits off the branch, and run finish again."],
  ]) {
    await t.test(name, () => {
      const { repo, bare, worktrees, batch, runLog } = setup({ tickets: 3 });
      writeFileSync(runLog, LOG(`- Remote: origin\n- Suite command: node "${suite}" ${where}`));
      worktrees.forEach((worktree, i) => commit(worktree, `t${i + 1}.txt`, "t\n"));
      run(repo, "merge", "int-01-x", "int-02-x", "int-03-x");
      const merges = git(repo, "log", "--first-parent", "--format=%h", "--abbrev=7", "-n", "3").split("\n").reverse();
      const pushed = git(bare, "rev-parse", "int");
      const finished = run(repo, "finish", runLog, ...batch);
      const late = git(repo, "log", "--all", "--reflog", "--format=%h", "--abbrev=7", "--grep=^late$");
      assert.equal(finished.stderr.trim().split("\n").at(-1), `HEAD moved from ${merges[from - 1]} to ${late} while finish ran, so nothing was recorded or pushed. ${advice(late)}`);
      assert.equal(finished.status, 1);
      assert.deepEqual([git(repo, "symbolic-ref", "--short", "HEAD"), git(repo, "rev-parse", "--short=7", "HEAD")], ["int", onBranch ? late : merges[2]]);
      assert.equal(git(bare, "rev-parse", "int"), pushed);
      assert.deepEqual(mergesRows(runLog), []);
      assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [true, true, true]);
    });
  }
});

test("a suite with 0 cores takes its own cores, so finish neither gates nor times it", () => {
  const slowSuite = join(root, "slow.mjs");
  writeFileSync(slowSuite, "setTimeout(() => {}, 1500);\n");
  const { repo, worktree, runLog } = setup({ suite: slowSuite, remote: false, facts: "\n- Suite cores: 0\n- Suite timeout: 0.01" });
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  assert.doesNotMatch(finished.stderr, /heavy-gate/);
});

const confirmScript = join(root, "confirm.mjs");
writeFileSync(
  confirmScript,
  `import { existsSync, writeFileSync } from "node:fs";
if (process.argv[2] === "fail") process.exit(1);
writeFileSync("skill.md", "Last confirmed at gate " + process.env.HEAVY_GATE_NAME + " " + existsSync(process.env.HEAVY_GATE) + "\\n");
`,
);
const suiteThatEditsAFile = join(root, "edits.mjs");
writeFileSync(suiteThatEditsAFile, `import { writeFileSync } from "node:fs";\nwriteFileSync("a.txt", "unrelated edit\\n");\n`);

test("finish runs the confirm command through the gate and commits only the files it moved", async (t) => {
  for (const [name, argument] of [["moves", ""], ["fails", " fail"]]) {
    await t.test(name, () => {
      const { repo, bare, worktree, runLog } = setup();
      commit(repo, "skill.md", "Last confirmed at old\n");
      writeFileSync(runLog, LOG(`- Remote: origin\n- Suite command: node "${suiteThatEditsAFile}"\n- Confirm command: node "${confirmScript}"${argument}`));
      const tip = commit(worktree, "b.txt", "b\n");
      run(repo, "merge", "int-01-x");
      const merged = git(repo, "rev-parse", "HEAD");
      const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree, "--passed", tip);
      assert.equal(git(repo, "status", "--porcelain", "a.txt"), "M a.txt");
      if (argument) {
        assert.equal(finished.status, 1);
        assert.match(finished.stdout, /confirm command failed \(exit 1\)/);
        assert.equal(git(repo, "rev-parse", "HEAD"), merged);
        return;
      }
      assert.equal(finished.status, 0, finished.stdout + finished.stderr);
      assert.match(finished.stdout, /sync commits moved to [0-9a-f]{7}/);
      assert.equal(git(repo, "log", "-1", "--format=%s"), `Confirm formal checks at ${merged.slice(0, 7)}`);
      assert.equal(git(repo, "rev-parse", "HEAD^"), merged);
      assert.equal(git(repo, "show", "HEAD:skill.md"), "Last confirmed at gate int true");
      assert.equal(git(bare, "rev-parse", "int"), git(repo, "rev-parse", "HEAD"));
    });
  }
});

test("a failing suite records the failure, pushes nothing, still cleans up, and exits 1", () => {
  const { repo, bare, worktree, runLog } = setup({ suite: failSuite });
  const pushed = git(bare, "rev-parse", "int");
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
  assert.equal(finished.status, 1);
  assert.equal(git(bare, "rev-parse", "int"), pushed);
  assert.match(finished.stdout, /not pushed; suite failed, log .*01-[0-9a-f]{7}\.log/);
  assert.match(mergesRows(runLog)[0], /\| fail \(exit 1\) \|/);
  assert.equal(existsSync(worktree), false);
});

test("merge takes the branches in order, aborts and skips one that conflicts, and exits 3", () => {
  const { repo, worktrees } = setup({ tickets: 3 });
  commit(worktrees[0], "b.txt", "b\n");
  commit(worktrees[1], "a.txt", "ticket\n");
  commit(worktrees[2], "c.txt", "c\n");
  commit(repo, "a.txt", "integration\n");
  const merged = run(repo, "merge", "int-01-x", "int-02-x", "int-03-x");
  assert.equal(merged.status, 3, merged.stderr);
  const [third, first] = git(repo, "log", "--first-parent", "--format=%h", "-n", "2").split("\n");
  assert.deepEqual(merged.stdout.trim().split("\n"), [
    `merged int-01-x into int: merge commit ${first}`,
    "conflict merging int-02-x into int, merge aborted: a.txt",
    `merged int-03-x into int: merge commit ${third}`,
  ]);
  assert.equal(git(repo, "show", "HEAD:a.txt"), "integration");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("a ticket whose branch came in with another ticket's branch is recorded within that ticket, and its worktree goes too", async (t) => {
  const joined = (facts) => {
    const made = setup({ remote: false, tickets: 3, ...facts });
    const [one, two, three] = made.worktrees;
    commit(one, "a.txt", "one\n");
    commit(two, "b.txt", "two\n");
    git(three, "merge", "-q", "--no-edit", "int-01-x");
    git(three, "merge", "-q", "--no-edit", "int-02-x");
    return { ...made, triples: (...ids) => ids.flatMap((id) => made.batch.slice(3 * (id - 1), 3 * id)) };
  };
  await t.test("the branch that holds the others is a fast-forward", () => {
    const { repo, worktrees, runLog, triples } = joined();
    const merged = run(repo, "merge", "int-03-x", "int-01-x", "int-02-x");
    assert.equal(merged.status, 0, merged.stdout + merged.stderr);
    const finished = run(repo, "finish", runLog, ...triples(3, 1, 2));
    assert.equal(finished.status, 0, finished.stdout + finished.stderr);
    const head = git(repo, "rev-parse", "HEAD").slice(0, 7);
    assert.deepEqual(mergesRows(runLog), [
      `| 03 | int-03-x | fast-forward | ${head} | pass | <minutes> |`,
      `| 01 | int-01-x | within 03 | ${head} | pass | 0 |`,
      `| 02 | int-02-x | within 03 | ${head} | pass | 0 |`,
    ]);
    assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [false, false, false]);
  });
  await t.test("a branch that conflicts on its own comes in with a later one that settled the conflict", () => {
    const { repo, worktrees, runLog, triples } = joined();
    commit(repo, "a.txt", "integration\n");
    spawnSync("git", ["merge", "-q", "int"], { cwd: worktrees[2], env });
    commit(worktrees[2], "a.txt", "both\n");
    const merged = run(repo, "merge", "int-01-x", "int-02-x", "int-03-x");
    assert.equal(merged.status, 0, merged.stdout + merged.stderr);
    assert.match(merged.stdout, /int-01-x is now in int, within another branch of this batch/);
    const [last, second] = git(repo, "log", "--first-parent", "--format=%H", "-n", "2").split("\n").map((sha) => sha.slice(0, 7));
    assert.equal(run(repo, "finish", runLog, ...triples(1, 2, 3)).status, 0);
    assert.deepEqual(mergesRows(runLog), [
      `| 02 | int-02-x | merge | ${second} | pass (batch ${last}) | 0 |`,
      `| 03 | int-03-x | merge | ${last} | pass | <minutes> |`,
      `| 01 | int-01-x | within 03 | ${last} | pass | 0 |`,
    ]);
  });
  await t.test("when the suite fails on that merge, the tickets within it are reset with it", () => {
    const { repo, worktrees, runLog, triples } = joined({ suite: markerSuite, tickets: 4 });
    commit(worktrees[3], "d.txt", "d\n");
    commit(worktrees[2], "broken.txt", "x\n");
    run(repo, "merge", "int-04-x", "int-03-x", "int-01-x", "int-02-x");
    const finished = run(repo, "finish", runLog, ...triples(4, 3, 1, 2));
    assert.equal(finished.status, 1);
    assert.match(finished.stdout, /^03 merge .*broke the suite/m);
    assert.match(finished.stdout, /^01 within 03: .*merge it again with 03$/m);
    assert.match(finished.stdout, /^02 within 03: .*merge it again with 03$/m);
    assert.deepEqual(mergesRows(runLog).map((row) => row.slice(0, 6)), ["| 04 |"]);
    assert.deepEqual(worktrees.map((worktree) => existsSync(worktree)), [true, true, true, false]);
  });
});

test("finish refuses a run log whose Facts block lacks the suite command, and records nothing", () => {
  const { repo, worktree, runLog } = setup();
  writeFileSync(runLog, LOG("- Remote: none"));
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
  assert.equal(finished.status, 1);
  assert.match(finished.stderr, /Suite command/);
  assert.deepEqual(mergesRows(runLog), []);
  assert.equal(existsSync(worktree), true);
});

test("a facts line scoped to the repo's folder wins over the general line", () => {
  const { repo, worktree, runLog } = setup({ suite: failSuite, remote: false });
  writeFileSync(runLog, LOG(`- Remote: none\n- Suite command: node "${failSuite}"\n- Suite command (repo): node "${passSuite}"`));
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  assert.equal(run(repo, "finish", runLog, "01", "int-01-x", worktree).status, 0);
});

test("a merger's fix commits on top of its merge pass with --passed at the tip, and the merge is recorded", () => {
  const { repo, worktree, runLog } = setup({ suite: failSuite, remote: false });
  commit(worktree, "b.txt", "b\n");
  commit(repo, "c.txt", "c\n");
  run(repo, "merge", "int-01-x");
  const merge = git(repo, "rev-parse", "HEAD");
  commit(repo, "d.txt", "d\n");
  const tip = commit(repo, "e.txt", "e\n");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree, "--passed", tip);
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  assert.deepEqual(mergesRows(runLog), [`| 01 | int-01-x | merge | ${merge.slice(0, 7)} | skipped (passed at ${tip.slice(0, 7)}) | 0 |`]);
});

test("finish refuses uncommitted changes of tracked files, because the pushed commit lacks them", () => {
  const { repo, bare, worktree, runLog } = setup();
  commit(repo, "skill.md", "committed\n");
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  const pushed = git(bare, "rev-parse", "int");
  writeFileSync(join(repo, "a.txt"), "edited\n");
  writeFileSync(join(repo, "skill.md"), "edited\n");
  git(repo, "add", "skill.md");
  writeFileSync(join(repo, "untracked.txt"), "x\n");
  const finish = () => run(repo, "finish", runLog, "01", "int-01-x", worktree);
  const refused = finish();
  assert.deepEqual([refused.status, refused.stdout, refused.stderr], [1, "", "finish tests and pushes the last commit, which lacks the changes to these files. Stash or undo them, and run finish again:\nM a.txt\nM  skill.md\n"]);
  assert.deepEqual([mergesRows(runLog), git(bare, "rev-parse", "int"), existsSync(worktree)], [[], pushed, true]);
  git(repo, "reset", "-q", "--hard");
  assert.equal(finish().status, 0, "an untracked file does not count");
});

test("finish refuses when HEAD does not hold the ticket's branch", () => {
  const { repo, worktree, runLog } = setup();
  commit(worktree, "b.txt", "b\n");
  commit(repo, "c.txt", "c\n");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
  assert.equal(finished.status, 1);
  assert.match(finished.stderr, /neither/);
  assert.deepEqual(mergesRows(runLog), []);
});

test("merge refuses a branch already in the integration branch, and bad arguments exit 2", () => {
  const { repo } = setup();
  assert.equal(run(repo, "merge", "int-01-x").status, 1);
  assert.equal(run(repo, "merge").status, 2);
  assert.equal(run(repo, "finish", "log.md").status, 2);
  assert.equal(run(repo, "nope").status, 2);
  assert.ok(readdirSync(repo).includes("a.txt"));
});

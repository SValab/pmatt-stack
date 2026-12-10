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
};
const passSuite = join(root, "pass.mjs");
const failSuite = join(root, "fail.mjs");
writeFileSync(passSuite, "console.log('suite ran');\n");
writeFileSync(failSuite, "process.exit(1);\n");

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

const setup = ({ suite = passSuite, remote = true } = {}) => {
  const dir = mkdtempSync(join(root, "case-"));
  const repo = join(dir, "repo");
  const bare = join(dir, "remote.git");
  git(dir, "init", "-q", "-b", "int", repo);
  commit(repo, "a.txt", "a\n");
  git(dir, "init", "-q", "--bare", bare);
  git(repo, "remote", "add", "origin", bare);
  git(repo, "push", "-q", "origin", "int");
  const worktree = join(dir, "wt-01");
  git(repo, "worktree", "add", "-q", "-b", "int-01-x", worktree, "int");
  const runLog = join(dir, "run-log.md");
  writeFileSync(runLog, LOG(`- Remote: ${remote ? "origin" : "none"}\n- Suite command: \`node "${suite}"\``));
  return { dir, repo, bare, worktree, runLog };
};
const mergesRows = (runLog) => readFileSync(runLog, "utf8").split("\n").filter((line) => /^\| 01 /.test(line));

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
  const { dir, repo, bare, worktree, runLog } = setup({ remote: false });
  const tip = commit(worktree, "b.txt", "b\n");
  commit(repo, "c.txt", "c\n");
  const before = git(bare, "rev-parse", "int");
  assert.match(run(repo, "merge", "int-01-x").stdout, /merge commit/);
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree, "--passed", tip);
  assert.equal(finished.status, 0, finished.stdout + finished.stderr);
  assert.match(finished.stdout, /suite pass in \d+\.\d min; no remote/);
  const head = git(repo, "rev-parse", "--short=7", "HEAD");
  assert.match(mergesRows(runLog)[0], new RegExp(`^\\| 01 \\| int-01-x \\| merge \\| ${head} \\| pass \\| \\d+\\.\\d \\|$`));
  assert.equal(readFileSync(join(dir, "suite-logs", `01-${head}.log`), "utf8").trim(), "suite ran");
  assert.match(finished.stderr, /heavy-gate: took .*int-gate/);
  assert.deepEqual(readdirSync(join(root, "int-gate")), []);
  assert.equal(git(bare, "rev-parse", "int"), before);
});

const confirmScript = join(root, "confirm.mjs");
writeFileSync(
  confirmScript,
  `import { existsSync, writeFileSync } from "node:fs";
if (process.argv[2] === "fail") process.exit(1);
writeFileSync("skill.md", "Last confirmed at gate " + process.env.HEAVY_GATE_NAME + " " + existsSync(process.env.HEAVY_GATE) + "\\n");
`,
);

test("finish runs the confirm command through the gate and commits only the files it moved", async (t) => {
  for (const [name, argument] of [["moves", ""], ["fails", " fail"]]) {
    await t.test(name, () => {
      const { repo, bare, worktree, runLog } = setup();
      commit(repo, "skill.md", "Last confirmed at old\n");
      writeFileSync(runLog, LOG(`- Remote: origin\n- Suite command: node "${passSuite}"\n- Confirm command: node "${confirmScript}"${argument}`));
      const tip = commit(worktree, "b.txt", "b\n");
      run(repo, "merge", "int-01-x");
      const merged = git(repo, "rev-parse", "HEAD");
      writeFileSync(join(repo, "a.txt"), "unrelated edit\n");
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

test("a failing suite records the failure, still cleans up, and exits 1", () => {
  const { repo, worktree, runLog } = setup({ suite: failSuite, remote: false });
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
  const finished = run(repo, "finish", runLog, "01", "int-01-x", worktree);
  assert.equal(finished.status, 1);
  assert.match(finished.stdout, /suite failed, log .*01-[0-9a-f]{7}\.log/);
  assert.match(mergesRows(runLog)[0], /\| fail \(exit 1\) \|/);
  assert.equal(existsSync(worktree), false);
});

test("a conflict aborts the merge and exits 3, leaving the integration branch as it was", () => {
  const { repo, worktree } = setup();
  commit(worktree, "a.txt", "ticket\n");
  const before = commit(repo, "a.txt", "integration\n");
  const merged = run(repo, "merge", "int-01-x");
  assert.equal(merged.status, 3, merged.stderr);
  assert.match(merged.stdout, /conflict .*a\.txt/);
  assert.equal(git(repo, "rev-parse", "HEAD"), before);
  assert.equal(git(repo, "status", "--porcelain"), "");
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

test("finish refuses when HEAD is not the ticket's merge", () => {
  const { repo, worktree, runLog } = setup();
  commit(worktree, "b.txt", "b\n");
  run(repo, "merge", "int-01-x");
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

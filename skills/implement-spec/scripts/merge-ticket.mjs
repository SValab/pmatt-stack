import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { takeSlot } from "./heavy-gate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CONFLICT = 3;

class MergeError extends Error {}

const git = (...args) => {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return { ok: result.status === 0, out: `${result.stdout}${result.stderr}`.trim() };
};
const gitValue = (...args) => {
  const result = git(...args);
  if (!result.ok) throw new MergeError(`git ${args.join(" ")} failed: ${result.out}`);
  return result.out;
};
const node = (script, ...args) => {
  const result = spawnSync(process.execPath, [join(here, script), ...args], { encoding: "utf8" });
  return { ok: result.status === 0, out: `${result.stdout}${result.stderr}`.trim() };
};

const repoName = () => basename(dirname(gitValue("rev-parse", "--path-format=absolute", "--git-common-dir")));

const facts = (runLog) => {
  const lines = readFileSync(runLog, "utf8").split(/\r?\n/);
  const start = lines.indexOf("## Facts");
  if (start === -1) throw new MergeError(`No "## Facts" block in ${runLog}.`);
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  const found = new Map(
    lines.slice(start + 1, end === -1 ? undefined : end).flatMap((line) => {
      const match = line.match(/^- ([^:]+): (.+)$/);
      return match ? [[match[1].trim(), match[2].trim().replace(/^`(.*)`$/, "$1")]] : [];
    }),
  );
  const repo = repoName();
  return (key, fallback) => {
    const value = found.get(`${key} (${repo})`) ?? found.get(key) ?? fallback;
    if (value === undefined) throw new MergeError(`The Facts block of ${runLog} has no "- ${key}:" line.`);
    return value;
  };
};

const merge = ([ticketBranch]) => {
  if (!ticketBranch) return usage();
  const branch = gitValue("symbolic-ref", "--short", "HEAD");
  if (!git("rev-parse", "--verify", "--quiet", `refs/heads/${ticketBranch}`).ok) throw new MergeError(`No branch ${ticketBranch}.`);
  if (git("merge-base", "--is-ancestor", ticketBranch, "HEAD").ok) throw new MergeError(`${ticketBranch} is already in ${branch}.`);
  if (git("merge", "--ff-only", ticketBranch).ok) {
    console.log(`merged ${ticketBranch} into ${branch}: fast-forward to ${gitValue("rev-parse", "--short", "HEAD")}`);
    return 0;
  }
  const noFf = git("merge", "--no-ff", "--no-edit", ticketBranch);
  if (noFf.ok) {
    console.log(`merged ${ticketBranch} into ${branch}: merge commit ${gitValue("rev-parse", "--short", "HEAD")}`);
    return 0;
  }
  if (!git("rev-parse", "--verify", "--quiet", "MERGE_HEAD").ok) throw new MergeError(noFf.out);
  const conflicted = git("diff", "--name-only", "--diff-filter=U").out.split("\n").filter(Boolean);
  gitValue("merge", "--abort");
  console.log(`conflict merging ${ticketBranch} into ${branch}, merge aborted: ${conflicted.join(", ")}`);
  return CONFLICT;
};

const mergeKind = (ticketBranch) => {
  const head = gitValue("rev-parse", "HEAD");
  if (head === gitValue("rev-parse", ticketBranch)) return { head, kind: "fast-forward" };
  const parents = gitValue("rev-list", "--parents", "-n", "1", "HEAD").split(" ").slice(1);
  if (parents.length === 2 && parents[1] === gitValue("rev-parse", ticketBranch)) return { head, kind: "merge" };
  throw new MergeError(`HEAD is neither ${ticketBranch} nor its merge commit. Run finish right after merge.`);
};

const runSuite = async (command, logFile, gateName) => {
  mkdirSync(dirname(logFile), { recursive: true });
  const release = await takeSlot({ name: gateName, slots: 2, label: command });
  const fd = openSync(logFile, "w");
  const started = Date.now();
  const result = spawnSync(command, { shell: true, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  release();
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  return { passed: result.status === 0, minutes, suite: result.status === 0 ? "pass" : `fail (exit ${result.status ?? result.signal})` };
};

const changedFiles = () => git("diff", "--name-only").out.split("\n").filter(Boolean);

const confirmFormal = (command, logFile, gateName, sha) => {
  const before = new Set(changedFiles());
  mkdirSync(dirname(logFile), { recursive: true });
  const fd = openSync(logFile, "w");
  const result = spawnSync(command, {
    shell: true,
    stdio: ["ignore", fd, fd],
    env: { ...process.env, HEAVY_GATE: join(here, "heavy-gate.mjs"), HEAVY_GATE_NAME: gateName },
  });
  closeSync(fd);
  if (result.status !== 0) return { problem: `confirm command failed (exit ${result.status ?? result.signal}), log ${logFile}` };
  const moved = changedFiles().filter((file) => !before.has(file));
  if (!moved.length) return { note: "sync commits already current" };
  const committed = git("commit", "-q", "-m", `Confirm formal checks at ${sha}`, "--", ...moved);
  if (!committed.ok) return { problem: `confirm commit failed: ${committed.out}` };
  return { note: `sync commits moved to ${sha} in ${gitValue("rev-parse", "--short=7", "HEAD")}` };
};

const finish = async (args) => {
  const passedAt = args.indexOf("--passed");
  const passed = passedAt === -1 ? null : args.splice(passedAt, 2)[1];
  const [runLog, ticket, ticketBranch, worktree] = args;
  if (!runLog || !ticket || !ticketBranch || !worktree || (passedAt !== -1 && !passed)) return usage();
  const fact = facts(runLog);
  const suiteCommand = fact("Suite command");
  const remote = fact("Remote");
  const branch = gitValue("symbolic-ref", "--short", "HEAD");
  const { head, kind } = mergeKind(ticketBranch);
  const sha = head.slice(0, 7);

  const tested = passed !== null && git("rev-parse", `${passed}^{commit}`).out === head;
  const logFile = join(dirname(resolve(runLog)), "suite-logs", `${ticket}-${sha}.log`);
  const run = tested ? { passed: true, minutes: "0", suite: `skipped (passed at ${sha})` } : await runSuite(suiteCommand, logFile, branch);
  const problems = run.passed ? [] : [`suite failed, log ${logFile}`];
  const notes = [];
  const confirmCommand = fact("Confirm command", "none");
  if (confirmCommand !== "none") {
    const confirmed = confirmFormal(confirmCommand, logFile.replace(/\.log$/, "-confirm.log"), branch, sha);
    if (confirmed.problem) problems.push(confirmed.problem);
    else notes.push(confirmed.note);
  }

  const recorded = node("run-log.mjs", runLog, "add-merge", ticket, ticketBranch, kind, sha, run.suite, run.minutes);
  if (!recorded.ok) problems.push(`run log not updated: ${recorded.out}`);
  if (remote !== "none") {
    const pushed = git("push", remote, branch);
    if (!pushed.ok) problems.push(`push to ${remote} failed: ${pushed.out}`);
  }
  const cleaned = node("cleanup-worktree.mjs", worktree, ticketBranch);
  if (!cleaned.ok) problems.push(`worktree not removed: ${cleaned.out}`);

  const pushNote = remote === "none" ? "no remote" : `pushed to ${remote}`;
  console.log(`${ticket} ${kind} ${sha}: suite ${run.suite} in ${run.minutes} min; ${[...notes, pushNote].join("; ")}${problems.length ? `; ${problems.join("; ")}` : ""}`);
  return problems.length ? 1 : 0;
};

const usage = () => {
  console.error(
    "Usage: node merge-ticket.mjs merge <ticket-branch>\n" +
      "       node merge-ticket.mjs finish <run-log.md> <ticket> <ticket-branch> <worktree> [--passed <sha>]",
  );
  return 2;
};

const subcommands = { merge, finish };
const [name, ...rest] = process.argv.slice(2);
try {
  process.exit(subcommands[name] ? await subcommands[name](rest) : usage());
} catch (error) {
  if (!(error instanceof MergeError)) throw error;
  console.error(error.message);
  process.exit(1);
}

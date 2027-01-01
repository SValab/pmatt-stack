import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_TIMEOUT_MINUTES, runGated } from "./heavy-gate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CONFLICT = 3;
const NO_RESULT = 125;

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

const mergeOne = (ticketBranch, branch, mayFastForward) => {
  if (mayFastForward && git("merge", "--ff-only", ticketBranch).ok) {
    console.log(`merged ${ticketBranch} into ${branch}: fast-forward to ${gitValue("rev-parse", "--short", "HEAD")}`);
    return true;
  }
  const noFf = git("merge", "--no-ff", "--no-edit", ticketBranch);
  if (noFf.ok) {
    console.log(`merged ${ticketBranch} into ${branch}: merge commit ${gitValue("rev-parse", "--short", "HEAD")}`);
    return true;
  }
  if (!git("rev-parse", "--verify", "--quiet", "MERGE_HEAD").ok) throw new MergeError(noFf.out);
  const conflicted = git("diff", "--name-only", "--diff-filter=U").out.split("\n").filter(Boolean);
  gitValue("merge", "--abort");
  console.log(`conflict merging ${ticketBranch} into ${branch}, merge aborted: ${conflicted.join(", ")}`);
  return false;
};

const isIn = (ticketBranch, commit) => git("merge-base", "--is-ancestor", ticketBranch, commit).ok;

const merge = (ticketBranches) => {
  if (!ticketBranches.length) return usage();
  const branch = gitValue("symbolic-ref", "--short", "HEAD");
  for (const ticketBranch of ticketBranches) {
    if (!git("rev-parse", "--verify", "--quiet", `refs/heads/${ticketBranch}`).ok) throw new MergeError(`No branch ${ticketBranch}.`);
    if (isIn(ticketBranch, "HEAD")) throw new MergeError(`${ticketBranch} is already in ${branch}.`);
  }
  const merged = new Set();
  for (const ticketBranch of ticketBranches) {
    if (!isIn(ticketBranch, "HEAD") && mergeOne(ticketBranch, branch, merged.size === 0)) merged.add(ticketBranch);
  }
  const rest = ticketBranches.filter((ticketBranch) => !merged.has(ticketBranch));
  const within = rest.filter((ticketBranch) => isIn(ticketBranch, "HEAD"));
  for (const ticketBranch of within) console.log(`${ticketBranch} is now in ${branch}, within another branch of this batch`);
  return within.length === rest.length ? 0 : CONFLICT;
};

const short = (sha) => sha.slice(0, 7);

const belowMergersFixes = (head, ticketBranch) => {
  let commit = head;
  for (;;) {
    const parents = gitValue("rev-list", "--parents", "-n", "1", commit).split(" ").slice(1);
    if (parents.length !== 1 || !isIn(ticketBranch, parents[0])) return commit;
    commit = parents[0];
  }
};

const mergesOf = (tickets, head) => {
  const left = tickets.map((ticket) => ({ ...ticket, tip: gitValue("rev-parse", ticket.ticketBranch) }));
  const holder = left.find(({ ticketBranch }) => left.every(({ tip }) => isIn(tip, ticketBranch)));
  let commit = holder ? belowMergersFixes(head, holder.ticketBranch) : head;
  const merges = [];
  const take = (isMerge, kind) => {
    const at = left.findLastIndex(isMerge);
    if (at === -1) return false;
    const [ticket] = left.splice(at, 1);
    merges.unshift({ ...ticket, kind, sha: commit, within: [] });
    return true;
  };
  while (left.length) {
    if (take(({ tip }) => tip === commit, "fast-forward")) break;
    const parents = gitValue("rev-list", "--parents", "-n", "1", commit).split(" ").slice(1);
    if (parents.length !== 2 || !take(({ tip }) => tip === parents[1], "merge")) break;
    commit = parents[0];
  }
  for (const ticket of left) {
    const outer = merges.find(({ tip }) => isIn(ticket.tip, tip));
    if (!outer) throw new MergeError(`${short(commit)} is neither ${ticket.ticketBranch} nor its merge commit, and no other branch of this batch holds ${ticket.ticketBranch}. Run finish right after merge, with the same batch.`);
    outer.within.push(ticket);
  }
  return merges;
};

const logOf = (job, entry) => join(dirname(resolve(job.runLog)), "suite-logs", `${entry.ticket}-${short(entry.sha)}.log`);

const refuseNewerCommits = ({ sha, passed }, now) => {
  if (now === sha) return;
  const late = short(now);
  const advice = git("symbolic-ref", "-q", "HEAD").ok
    ? `Take the newer commits off the branch, and run finish again${passed ? ` with --passed ${short(sha)}` : ""}.`
    : `No branch holds ${late}: keep it with "git branch <name> ${late}", run finish again, and then cherry-pick it.`;
  throw new MergeError(`HEAD moved from ${short(sha)} to ${late} while finish ran, so nothing was recorded or pushed. ${advice}`);
};

const runSuite = async (job, entry) => {
  const sha = gitValue("rev-parse", "HEAD");
  const log = logOf(job, entry);
  mkdirSync(dirname(log), { recursive: true });
  const fd = openSync(log, "w");
  const started = Date.now();
  const { status, timedOut } = await runGated({
    argv: [job.suite],
    cores: job.cores,
    exclusive: job.exclusive,
    ungated: job.takesOwnCores,
    timeoutMinutes: job.timeoutMinutes,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  if (status === NO_RESULT) throw new MergeError(`The suite gave no result (exit ${NO_RESULT}), so nothing was recorded or pushed. Run finish again. Log ${log}:\n${readFileSync(log, "utf8").trim().split("\n").slice(-5).join("\n")}`);
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  const suite = status === 0 ? "pass" : timedOut ? `fail (timed out after ${job.timeoutMinutes} min)` : `fail (exit ${status})`;
  const run = { sha, passed: status === 0, minutes, log, suite };
  refuseNewerCommits(run, gitValue("rev-parse", "HEAD"));
  return run;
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
  return { hasCommitted: true, note: `sync commits moved to ${sha} in ${gitValue("rev-parse", "--short=7", "HEAD")}` };
};

const settle = (job, merges, run) => {
  const last = merges.at(-1);
  const sha = short(last.sha);
  const confirmed = job.confirm === "none" ? {} : confirmFormal(job.confirm, run.log.replace(/\.log$/, "-confirm.log"), job.branch, sha);
  const shared = [...(run.passed ? [] : [`suite failed, log ${run.log}`]), ...(confirmed.problem ? [confirmed.problem] : [])];
  const notes = confirmed.note ? [confirmed.note] : [];
  const tip = gitValue("rev-parse", "HEAD");
  refuseNewerCommits(run, confirmed.hasCommitted ? gitValue("rev-parse", `${tip}^`) : tip);
  const rows = merges.flatMap((merged) => {
    const [suite, minutes] = merged === last ? [run.suite, run.minutes] : [`pass (batch ${sha})`, "0"];
    return [{ entry: merged, suite, minutes }, ...merged.within.map((ticket) => ({ entry: { ...ticket, kind: `within ${merged.ticket}`, sha: merged.sha }, suite, minutes: "0" }))];
  }).map(({ entry, suite, minutes }) => {
    const recorded = node("run-log.mjs", job.runLog, "add-merge", entry.ticket, entry.ticketBranch, entry.kind, short(entry.sha), suite, minutes);
    return { entry, suite, minutes, recorded: recorded.ok ? [] : [`run log not updated: ${recorded.out}`] };
  });
  const noPush = job.remote === "none" ? "no remote" : run.passed ? undefined : "not pushed";
  const pushed = noPush ? { ok: true } : git("push", job.remote, `${tip}:refs/heads/${job.branch}`);
  const pushProblems = pushed.ok ? [] : [`push to ${job.remote} failed: ${pushed.out}`];
  const pushNote = noPush ?? `pushed to ${job.remote}`;
  return rows.map(({ entry, suite, minutes, recorded }) => {
    const cleaned = node("cleanup-worktree.mjs", entry.worktree, entry.ticketBranch);
    const problems = [...shared, ...recorded, ...pushProblems, ...(cleaned.ok ? [] : [`worktree not removed: ${cleaned.out}`])];
    const line = `${entry.ticket} ${entry.kind} ${short(entry.sha)}: suite ${suite} in ${minutes} min; ${[...notes, pushNote].join("; ")}`;
    return { line: problems.length ? `${line}; ${problems.join("; ")}` : line, ok: !problems.length };
  });
};

const baseBefore = (branch, first) => {
  if (first.kind === "merge") return gitValue("rev-parse", `${first.sha}^1`);
  const positions = gitValue("reflog", "show", "--format=%H", `refs/heads/${branch}`).split("\n");
  const at = positions.indexOf(first.sha);
  const before = at === -1 ? undefined : positions.slice(at).find((sha) => sha !== first.sha);
  if (!before) throw new MergeError(`The reflog of ${branch} does not show where it was before the fast-forward to ${short(first.sha)}. Reset it by hand.`);
  return before;
};

const bisect = async (job, merges, headRun) => {
  let [good, goodRun] = [0, undefined];
  let [bad, badRun] = [merges.length, headRun];
  try {
    while (bad - good > 1) {
      const mid = Math.floor((good + bad) / 2);
      gitValue("checkout", "-q", "--detach", merges[mid - 1].sha);
      const run = await runSuite(job, merges[mid - 1]);
      if (run.passed) [good, goodRun] = [mid, run];
      else [bad, badRun] = [mid, run];
    }
  } finally {
    gitValue("checkout", "-q", job.branch);
  }
  refuseNewerCommits(headRun, gitValue("rev-parse", "HEAD"));
  const culprit = merges[bad - 1];
  const target = good ? merges[good - 1].sha : baseBefore(job.branch, merges[0]);
  const reset = git("reset", "-q", "--keep", target);
  if (!reset.ok) throw new MergeError(`${culprit.ticket} broke the suite, log ${badRun.log}; git reset --keep ${short(target)} failed, so nothing was recorded: ${reset.out}`);
  const resetNote = `${job.branch} reset to ${short(target)}`;
  const undone = (entry, line) => [
    { ok: false, line },
    ...entry.within.map(({ ticket }) => ({ ok: false, line: `${ticket} within ${entry.ticket}: ${resetNote}, merge it again with ${entry.ticket}` })),
  ];
  return [
    ...(good ? settle(job, merges.slice(0, good), goodRun) : []),
    ...undone(culprit, `${culprit.ticket} ${culprit.kind} ${short(culprit.sha)}: suite ${badRun.suite} in ${badRun.minutes} min, log ${badRun.log}; broke the suite; ${resetNote}, merge it again after a fix`),
    ...merges.slice(bad).flatMap((entry) => undone(entry, `${entry.ticket} ${entry.kind} ${short(entry.sha)}: not tested on its own; ${resetNote}, merge it again`)),
  ];
};

const finish = async (args) => {
  const passedAt = args.indexOf("--passed");
  const passed = passedAt === -1 ? null : args.splice(passedAt, 2)[1];
  const [runLog, ...triples] = args;
  if (!runLog || !triples.length || triples.length % 3 || (passedAt !== -1 && !passed)) return usage();
  const changed = gitValue("status", "--porcelain", "--untracked-files=no");
  if (changed) throw new MergeError(`finish tests and pushes the last commit, which lacks the changes to these files. Stash or undo them, and run finish again:\n${changed}`);
  const fact = facts(runLog);
  const job = {
    runLog,
    suite: fact("Suite command"),
    remote: fact("Remote"),
    confirm: fact("Confirm command", "none"),
    cores: Number(fact("Suite cores", "")),
    exclusive: fact("Suite cores", "") === "exclusive",
    takesOwnCores: fact("Suite cores", "") === "0",
    timeoutMinutes: Number(fact("Suite timeout", "")) || DEFAULT_TIMEOUT_MINUTES,
    branch: gitValue("symbolic-ref", "--short", "HEAD"),
  };
  const head = gitValue("rev-parse", "HEAD");
  const merges = mergesOf(
    Array.from({ length: triples.length / 3 }, (_, i) => ({ ticket: triples[3 * i], ticketBranch: triples[3 * i + 1], worktree: triples[3 * i + 2] })),
    head,
  );
  const last = merges.at(-1);
  const tested = passed !== null && git("rev-parse", `${passed}^{commit}`).out === head;
  const run = tested ? { sha: head, passed: true, minutes: "0", log: logOf(job, last), suite: `skipped (passed at ${short(head)})` } : await runSuite(job, last);
  const results = run.passed || merges.length === 1 ? settle(job, merges, run) : await bisect(job, merges, run);
  for (const { line } of results) console.log(line);
  return results.every(({ ok }) => ok) ? 0 : 1;
};

const usage = () => {
  console.error(
    "Usage: node merge-ticket.mjs merge <ticket-branch> [<ticket-branch> ...]\n" +
      "       node merge-ticket.mjs finish <run-log.md> <ticket> <ticket-branch> <worktree> [<ticket> <ticket-branch> <worktree> ...] [--passed <sha>]",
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

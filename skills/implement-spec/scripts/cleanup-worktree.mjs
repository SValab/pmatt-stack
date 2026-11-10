// Removes a merged ticket's agent worktree and its branches.
// Usage: node cleanup-worktree.mjs <worktree> <ticket-branch>
// Run it from the main checkout. Exits non-zero, touching nothing, when the worktree holds uncommitted work.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { basename, resolve } from "node:path";

const [worktreeArg, ticketBranch] = process.argv.slice(2);
if (!worktreeArg || !ticketBranch) {
  console.error("Usage: node cleanup-worktree.mjs <worktree> <ticket-branch>");
  process.exit(2);
}
const worktree = resolve(worktreeArg);
const harnessBranch = `worktree-${basename(worktree)}`;

const git = (...args) => {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return { ok: result.status === 0, out: `${result.stdout}${result.stderr}`.trim() };
};

if (existsSync(worktree)) {
  const status = git("-C", worktree, "status", "--porcelain");
  if (!status.ok) {
    console.error(`git status failed in ${worktree}:\n${status.out}`);
    process.exit(1);
  }
  if (status.out !== "") {
    console.error(`Uncommitted work in ${worktree}; nothing removed:\n${status.out}`);
    process.exit(1);
  }
  git("worktree", "unlock", worktree);
  // Not `git worktree remove`: on Windows it follows node_modules junctions and deletes their targets.
  // rmSync unlinks a junction without following it.
  try {
    rmSync(worktree, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
  } catch (err) {
    if (err.code !== "EBUSY") throw err;
    console.error(`${worktree} is in use. When a Claude session owns it, archive that session, then rerun.`);
    process.exit(1);
  }
}
git("worktree", "prune");

let failed = false;
for (const branch of [ticketBranch, harnessBranch]) {
  if (!git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`).ok) continue;
  const deleted = git("branch", "-d", branch);
  console.log(deleted.out);
  if (!deleted.ok) failed = true;
}
if (existsSync(worktree)) {
  console.error(`Folder still present: ${worktree}`);
  failed = true;
}
process.exit(failed ? 1 : 0);

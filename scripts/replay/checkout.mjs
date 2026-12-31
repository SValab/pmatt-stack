import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { attempt, git } from "../../skills/multi-machine/scripts/shell.mjs";
import { ReplayError, textOf } from "./cases.mjs";

export const removeFolder = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

export const checkOutAlone = (folder, source, commit, branch) => {
  removeFolder(folder);
  mkdirSync(folder, { recursive: true });
  git(["init", "-q"], folder);
  git(["config", "core.longpaths", "true"], folder);
  git(["fetch", "-q", "--no-tags", "--no-auto-maintenance", source, commit], folder);
  git(["checkout", "-q", ...(branch ? ["-b", branch] : ["--detach"]), commit], folder);
  rmSync(join(folder, ".git", "FETCH_HEAD"));
  for (const key of ["user.name", "user.email"]) {
    const { ok, text } = attempt(["config", key], source);
    if (ok) git(["config", key, text], folder);
  }
};

export const fullCommit = (repo, commit) => git(["rev-parse", "--verify", `${commit}^{commit}`], repo);

const proveNothingLater = (folder, commit) => {
  const ancestors = new Set(git(["rev-list", commit], folder).split("\n"));
  const held = git(["cat-file", "--batch-all-objects", "--batch-check=%(objecttype) %(objectname)"], folder)
    .split("\n")
    .filter((line) => line.startsWith("commit "))
    .map((line) => line.slice("commit ".length));
  const proof = {
    commits: held.length,
    later: held.filter((object) => !ancestors.has(object)),
    remotes: git(["remote"], folder).split("\n").filter(Boolean),
    borrowsObjects: existsSync(join(folder, ".git", "objects", "info", "alternates")),
  };
  if (proof.later.length || proof.remotes.length || proof.borrowsObjects) throw new ReplayError(`${folder} can reach later work: ${JSON.stringify(proof)}`);
  return proof;
};

export const checkOutPlugin = (work, source, commit) => {
  const full = fullCommit(source, commit);
  const folder = join(work, "plugins", full.slice(0, 7));
  const isReady = existsSync(join(folder, ".git")) && attempt(["rev-parse", "HEAD"], folder).text === full && attempt(["status", "--porcelain"], folder).text === "";
  if (!isReady) checkOutAlone(folder, source, full);
  return folder;
};

const isBinary = (path) => readFileSync(path).subarray(0, 8000).includes(0);

const copyFiles = (checkout, files, rewrite) => {
  const byTarget = new Map(files.map((entry) => [entry.to, entry]));
  for (const { from, to, ...changes } of byTarget.values()) {
    if (git(["ls-files", "--", to], checkout)) throw new ReplayError(`${to} is in the start commit, so a copy of it would count as the arm's change`);
    const target = join(checkout, to);
    mkdirSync(dirname(target), { recursive: true });
    if (isBinary(from)) copyFileSync(from, target);
    else writeFileSync(target, rewrite(textOf(from, changes)));
  }
  const ignored = [...byTarget.keys()].map((to) => `/${to.replaceAll("\\", "/").replace(/[*?[\]]/g, "\\$&")}\n`);
  mkdirSync(join(checkout, ".git", "info"), { recursive: true });
  appendFileSync(join(checkout, ".git", "info", "exclude"), `\n${ignored.join("")}`);
};

export const makeCheckout = ({ checkout, source, commit, branch, files, rewrite }) => {
  const base = fullCommit(source, commit);
  checkOutAlone(checkout, source, base, branch);
  const history = proveNothingLater(checkout, base);
  copyFiles(checkout, files, rewrite);
  return { base, history };
};

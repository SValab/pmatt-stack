import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { attempt } from "./shell.mjs";

export const FACTS_FILE = "docs/agents/machines.md";

const atOrAbove = (folder) => {
  if (existsSync(join(folder, FACTS_FILE))) return folder;
  return dirname(folder) === folder ? undefined : atOrAbove(dirname(folder));
};

export const projectOf = (folder) => {
  const { ok, text } = attempt(["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-dir", "--git-common-dir"], folder);
  const [worktree, gitFolder, mainGitFolder] = text.split("\n");
  const isLinkedWorktree = ok && gitFolder !== mainGitFolder;
  return isLinkedWorktree ? atOrAbove(dirname(worktree)) ?? atOrAbove(dirname(mainGitFolder)) : atOrAbove(folder);
};

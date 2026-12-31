import { readFileSync } from "node:fs";
import { join } from "node:path";
import { attempt } from "./shell.mjs";

const thisPlugin = join(import.meta.dirname, "..", "..", "..");

export const pluginCommit = (plugin = thisPlugin) => {
  const isItsOwnRepo = attempt(["rev-parse", "--show-prefix"], plugin);
  const { ok, text } = attempt(["describe", "--always", "--dirty", "--abbrev=7", "--exclude=*"], plugin);
  if (ok && isItsOwnRepo.text === "") return text;
  return `version ${JSON.parse(readFileSync(join(plugin, ".claude-plugin", "plugin.json"), "utf8")).version}`;
};

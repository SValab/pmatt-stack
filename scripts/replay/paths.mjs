import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const PLUGIN = "pmatt-stack";
export const INSTALLED_PLUGIN = join(homedir(), ".claude", "plugins", "cache", PLUGIN);

export const slashes = (path) => path.replaceAll("\\", "/");
const absolute = (path) => slashes(resolve(path)).replace(/\/$/, "");
const splitDrive = (path) => /^(?:([A-Za-z]):)?\/(.*)$/.exec(absolute(path)).slice(1);
const gitBashForm = (path) => {
  const [drive, rest] = splitDrive(path);
  return drive ? `/${drive.toLowerCase()}/${rest}` : `/${rest}`;
};

const SEPARATOR = String.raw`[\\/]+`;
const pattern = (folder) => {
  const [drive, rest] = splitDrive(folder);
  const start = drive ? String.raw`(?:(?<!\w)${drive}:|(?<![\w.])${SEPARATOR}${drive})` : String.raw`(?<![\w.])`;
  return start + SEPARATOR + rest.split("/").map((part) => part.replace(/[^\w]/g, (mark) => `\\${mark}`)).join(SEPARATOR) + String.raw`(?![\w-]|\.\w)`;
};

export const mentions = (text, folder) => new RegExp(pattern(folder), "i").test(text);
export const isInside = (path, folder) => mentions(absolute(path), folder);

const spellAlike = (found, target) => {
  const rooted = /^[\\/]+/.exec(found)?.[0];
  const spelled = rooted ? rooted + gitBashForm(target).slice(1) : absolute(target);
  const backslashes = /\\+/.exec(found)?.[0];
  return backslashes ? spelled.replaceAll("/", backslashes) : spelled;
};

export const pathRewriter = (moves) => {
  const longestFirst = moves.toSorted(([a], [b]) => absolute(b).length - absolute(a).length);
  const anyOfThem = new RegExp(longestFirst.map(([from]) => `(${pattern(from)})`).join("|"), "gi");
  return (text) => text.replace(anyOfThem, (found, ...groups) => spellAlike(found, longestFirst[groups.findIndex((group) => group !== undefined)][1]));
};

const COMMAND_ENDINGS = ["", " *", "/*", '"*', "'*"];
export const denyRules = (folder) => {
  const forms = [...new Set([absolute(folder), gitBashForm(folder), absolute(folder).replaceAll("/", "\\")])];
  const commands = forms.flatMap((form) => COMMAND_ENDINGS.map((ending) => `*${form}${form.includes("\\") ? ending.replace("/", "\\") : ending}`));
  return [
    ...["Read", "Edit"].map((tool) => `${tool}(/${gitBashForm(folder)}/**)`),
    ...["Bash", "PowerShell"].flatMap((tool) => commands.map((command) => `${tool}(${command})`)),
  ];
};

export const spellOut = (text, cwd) =>
  text
    .replace(/(?:\.\.[\\/]+)+[^\s"';|&)]*/g, (relative) => absolute(join(cwd, relative)))
    .replace(/(?<![\w/\\.])(?:~|\$HOME|\$\{HOME\})(?=[\\/])/g, () => absolute(homedir()));

export const isSameFolder = (a, b) => {
  try {
    const [one, other] = [a, b].map((path) => realpathSync.native(path));
    return process.platform === "win32" ? one.toLowerCase() === other.toLowerCase() : one === other;
  } catch {
    return false;
  }
};

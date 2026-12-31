import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { INSTALLED_PLUGIN, isInside } from "./paths.mjs";

export class ReplayError extends Error {}

const RESERVED = ["plugins", "review"];

const checkNames = ({ arms, cases }) => {
  for (const name of [...Object.keys(arms), ...Object.keys(cases)]) {
    if (!/^[\w][\w.-]*$/.test(name) || RESERVED.includes(name)) throw new ReplayError(`"${name}" cannot name a case or an arm, because it names a folder`);
  }
  for (const [id, { arms: names }] of Object.entries(cases)) {
    for (const name of names) if (!arms[name]) throw new ReplayError(`Case ${id} names the unknown arm ${name}`);
  }
};

export const loadCases = (file) => {
  const base = dirname(resolve(file));
  const at = (path) => path && resolve(base, path);
  const settings = JSON.parse(readFileSync(file, "utf8"));
  checkNames(settings);
  const filesAt = (files = []) => files.map((entry) => ({ ...entry, from: at(entry.from) }));
  const cases = Object.entries(settings.cases).map(([id, one]) => ({
    ...one,
    id,
    brief: at(one.brief),
    criteria: at(one.criteria),
    findings: at(one.findings),
    spec: (one.spec ?? []).map(at),
    standards: one.standards ?? [],
    files: filesAt(one.files),
  }));
  const arms = Object.fromEntries(Object.entries(settings.arms).map(([name, arm]) => [name, { ...arm, name, files: filesAt(arm.files) }]));
  return {
    env: {}, hide: [], sampleSeconds: 15, passMarks: [],
    ...settings,
    arms,
    cases,
    otherPlugins: [settings.plugin.source, ...settings.plugin.namedAs, INSTALLED_PLUGIN],
  };
};

export const select = ({ cases, arms }, { case: ids, arm: names }) => {
  const unknown = [...(ids ?? []).filter((id) => !cases.some((one) => one.id === id)), ...(names ?? []).filter((name) => !arms[name])];
  if (unknown.length) throw new ReplayError(`Unknown case or arm: ${unknown.join(", ")}`);
  return cases
    .filter(({ id }) => !ids || ids.includes(id))
    .map((one) => ({ ...one, arms: one.arms.filter((name) => !names || names.includes(name)).map((name) => arms[name]) }))
    .filter((one) => one.arms.length);
};

export const checkWorkFolder = ({ source, hide, otherPlugins }, work) => {
  const around = [source, ...hide, ...otherPlugins].find((folder) => isInside(work, folder));
  if (around) throw new ReplayError(`--work must be outside ${around}, because an arm may not read that folder`);
};

export const armFolder = (root, { id }, { name }) => join(root, id, name);

export const readOptional = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
};

export const textOf = (path, { until, replace = [] } = {}) => {
  let text = readFileSync(path, "utf8");
  if (until !== undefined) {
    const lines = text.split("\n");
    const end = lines.findIndex((line) => line.trim().startsWith(until.trim()));
    if (end === -1) throw new ReplayError(`${path} has no line that starts with "${until}"`);
    text = lines.slice(0, end).map((line) => `${line}\n`).join("");
    if (path.endsWith(".md")) text = text.replace(/^(\s*[-*] )\[[xX]\]/gm, "$1[ ]");
  }
  return replace.reduce((changed, [from, to]) => changed.replaceAll(from, to), text);
};

export const sharedText = ({ files }, path) => textOf(path, files.find(({ from }) => from === path));

export const criteriaOf = (one) =>
  [...sharedText(one, one.criteria).matchAll(/^\s*[-*] \[[ xX]\] (.+(?:\r?\n(?!\s*(?:[-*#]|\d+\.)\s|\s*$).+)*)/gm)].map(([, text]) => text.replace(/\s*\r?\n\s*/g, " "));

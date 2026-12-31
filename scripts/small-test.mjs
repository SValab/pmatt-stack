import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { git } from "../skills/multi-machine/scripts/shell.mjs";
import { fullCommit, removeFolder } from "./replay/checkout.mjs";
import { slashes } from "./replay/paths.mjs";

const USAGE = `Usage: node small-test.mjs --arm <name>=<plugin commit>[,<model>[,<effort>]] [--arm ...] --out <folder> --work <folder> [--trials 3] [--minutes 30] [--usd 6]
Every build runs at the same time. Without PMATT_EVAL=1, it prints the plan and starts nothing.`;
const HERE = import.meta.dirname;
const PLUGIN_REPO = join(HERE, "..");
const SMALL = join(HERE, "replay", "small");
const CASE = "late-fee";

const parse = () => {
  const { values } = parseArgs({
    options: {
      arm: { type: "string", multiple: true }, out: { type: "string" }, work: { type: "string" },
      trials: { type: "string", default: "3" }, minutes: { type: "string", default: "30" }, usd: { type: "string", default: "6" },
    },
  });
  const arms = (values.arm ?? []).map((text) => /^([\w-]+)=([^,]+)(?:,([^,]+))?(?:,([^,]+))?$/.exec(text));
  if (!arms.length || arms.includes(null) || !values.out || !values.work) throw new Error(USAGE);
  return {
    out: resolve(values.out), work: resolve(values.work), trials: Number(values.trials), minutes: Number(values.minutes), usd: Number(values.usd),
    arms: arms.map(([, name, plugin, model = "claude-opus-5-6", effort]) => ({ name, plugin: fullCommit(PLUGIN_REPO, plugin), model, effort })),
  };
};

const makeProject = (folder) => {
  removeFolder(folder);
  cpSync(join(SMALL, "project"), folder, { recursive: true });
  git(["init", "-q", "-b", "main"], folder);
  for (const [key, value] of [["user.name", "Toolshed"], ["user.email", "toolshed@example.com"], ["core.autocrlf", "false"]]) git(["config", key, value], folder);
  git(["add", "."], folder);
  git(["commit", "-q", "-m", "Lend tools and take them back"], folder);
  return fullCommit(folder, "HEAD");
};

const writeCases = ({ out, work, arms, trials, minutes, usd }) => {
  const source = join(work, "source");
  const base = makeProject(source);
  mkdirSync(out, { recursive: true });
  const plugin = slashes(PLUGIN_REPO);
  const brief = readFileSync(join(SMALL, "brief.md"), "utf8").replaceAll("{{plugin}}", plugin).replaceAll("{{base}}", base);
  writeFileSync(join(out, "brief.md"), brief);
  const runs = arms.flatMap(({ name, ...arm }) => Array.from({ length: trials }, (_, index) => [`${name}-${index + 1}`, arm]));
  const file = join(out, "cases.json");
  writeFileSync(file, JSON.stringify({
    source,
    plugin: { source: plugin, namedAs: [plugin] },
    command: ["claude", "-p", "--agent", "pmatt-stack:pmatt-worker", "--permission-mode", "auto", "--permission-prompts", "none"],
    hide: [out, ...new Set(arms.map((arm) => join(work, "builds", "plugins", arm.plugin.slice(0, 7), "scripts")))],
    wide: `node '${slashes(join(SMALL, "checks.mjs"))}' .`,
    arms: Object.fromEntries(runs),
    cases: {
      [CASE]: {
        commit: base, branch: "ticket-07-late-fee", brief: "brief.md", timeLimitMinutes: minutes, maxBudgetUsd: usd,
        files: [{ from: join(SMALL, "ticket.md"), to: ".scratch/issues/07-late-fee.md" }],
        arms: runs.map(([name]) => name),
      },
    },
  }, null, 1));
  return file;
};

const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};
const row = (cells) => `| ${cells.join(" | ")} |`;

const report = ({ out, arms, trials }) => {
  const missed = [];
  const rows = arms.map(({ name }) => {
    const results = Array.from({ length: trials }, (_, index) => {
      const file = join(out, CASE, `${name}-${index + 1}`, "result.json");
      return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
    }).filter(Boolean);
    const good = results.filter(({ outcome, valid }) => outcome === "done" && valid);
    if (!good.length) return [name, `0 of ${trials}`, "", "", "", ""];
    const tails = good.map(({ checks }) => checks.wide.tail);
    for (const [index, tail] of tails.entries()) for (const [, what] of tail.matchAll(/^MISSED (.+?): /gm)) missed.push(`- ${name}, build ${index + 1}: ${what}`);
    const spread = (values, digits) => `${median(values).toFixed(digits)} (${values.map((value) => value.toFixed(digits)).join(", ")})`;
    return [
      name, `${good.length} of ${trials}`,
      spread(good.map(({ minutes }) => minutes), 1),
      spread(good.map(({ cost }) => cost), 2),
      spread(good.map(({ diff }) => diff.lines), 0),
      tails.map((tail) => /CHECKS (\d+\/\d+)/.exec(tail)?.[1] ?? "none").join(", "),
    ];
  });
  const heads = ["version", "valid builds", "minutes: median (each)", "USD: median (each)", "changed lines", "hidden checks passed"];
  return [row(heads), row(heads.map(() => "---")), ...rows.map(row), "", ...missed].join("\n");
};

try {
  const options = parse();
  const { arms, trials, usd, out, work } = options;
  if (process.env.PMATT_EVAL === "1") {
    const file = writeCases(options);
    const { status } = spawnSync(process.execPath, [join(HERE, "replay.mjs"), "run", file, "--out", out, "--work", join(work, "builds")], { stdio: "inherit" });
    console.log(`\n${report(options)}`);
    process.exitCode = status ?? 1;
  } else console.log(`${arms.map(({ name, plugin, model, effort }) => `${name}: ${trials} builds with plugin ${plugin.slice(0, 7)}, ${model}${effort ? `, ${effort}` : ""}`).join("\n")}\nAt most ${arms.length * trials * usd} USD in all. Set PMATT_EVAL=1 to start.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}

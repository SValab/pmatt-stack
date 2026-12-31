import { mkdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { hasResult, runArms } from "./replay/arms.mjs";
import { ReplayError, checkWorkFolder, loadCases, select } from "./replay/cases.mjs";
import { removeFolder } from "./replay/checkout.mjs";
import { gradeArms, isGraded } from "./replay/grade.mjs";
import { table } from "./replay/table.mjs";

const USAGE = `Usage:
  node replay.mjs run   <cases.json> --out <folder> --work <folder> [--case <id>]... [--arm <name>]...
  node replay.mjs grade <cases.json> --out <folder> --work <folder> [--case <id>]... [--arm <name>]...
  node replay.mjs table <cases.json> --out <folder>
  node replay.mjs clean <cases.json> --work <folder>
run and grade start claude only with PMATT_EVAL=1. Without it they print their plan.`;
const REVIEW_SESSIONS = 3;

const NEEDS = { run: ["out", "work"], grade: ["out", "work"], table: ["out"], clean: ["work"] };

const parse = () => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { out: { type: "string" }, work: { type: "string" }, case: { type: "string", multiple: true }, arm: { type: "string", multiple: true } },
    });
    const [command, file, ...rest] = positionals;
    if (!NEEDS[command] || !file || rest.length || NEEDS[command].some((name) => !values[name])) throw new ReplayError(USAGE);
    return { command, file, ...values };
  } catch (error) {
    throw error instanceof ReplayError ? error : new ReplayError(`${error.message}\n${USAGE}`);
  }
};

const printPlan = ({ command, settings, cases, out }) => {
  let sum = 0;
  for (const one of cases) {
    for (const arm of one.arms) {
      const isDone = command === "run" ? hasResult(out, one, arm) : isGraded(out, one, arm);
      const [minutes, budget] = command === "run" ? [one.timeLimitMinutes, one.maxBudgetUsd] : [settings.review.timeLimitMinutes, settings.review.maxBudgetUsd * REVIEW_SESSIONS];
      const version = [`plugin ${arm.plugin}`, arm.model, arm.effort].filter(Boolean).join(", ");
      console.log(`${one.id} ${arm.name} (${version}): ${isDone ? "has its result already" : `at most ${minutes} min${command === "run" ? "" : " a session"} and ${budget} USD`}`);
      if (!isDone) sum += budget;
    }
  }
  console.log(`At most ${sum} USD in all. Set PMATT_EVAL=1 to start.`);
};

const realFolder = (path) => {
  mkdirSync(path, { recursive: true });
  return realpathSync.native(path);
};

const main = async () => {
  const { command, file, out, work, ...chosen } = parse();
  const settings = loadCases(file);
  if (command === "table") return console.log(table({ settings, out: resolve(out) }));
  if (command === "clean") {
    for (const name of [...settings.cases.map(({ id }) => id), "plugins", "review"]) removeFolder(join(resolve(work), name));
    return undefined;
  }
  const cases = select(settings, chosen);
  checkWorkFolder(settings, resolve(work));
  if (process.env.PMATT_EVAL !== "1") return printPlan({ command, settings, cases, out: resolve(out) });
  const folders = { out: realFolder(out), work: realFolder(work) };
  return command === "run" ? runArms({ settings, cases, ...folders }) : gradeArms({ settings, cases, ...folders });
};

try {
  await main();
} catch (error) {
  if (!(error instanceof ReplayError)) throw error;
  console.error(error.message);
  process.exitCode = 2;
}

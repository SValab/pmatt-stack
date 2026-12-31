import { join } from "node:path";
import { armFolder, readOptional } from "./cases.mjs";

const UNKNOWN = "not known yet";
const row = (cells) => `| ${cells.join(" | ")} |`;
const markdown = (heads, rows) => [row(heads), row(heads.map(() => "---")), ...rows.map(row)].join("\n");
const shown = (value) => value ?? "";
const passed = (check) => (check ? (check.exit === 0 ? "pass" : "fail") : "");
const millions = (tokens) => `${(Object.values(tokens).reduce((sum, count) => sum + count, 0) / 1e6).toFixed(2)}M`;
const sum = (runs, pick) => runs.reduce((total, run) => total + pick(run), 0);
const atMost = (value, limit) => value <= limit + 1e-9;
const isAtMostPercent = (value, percent, of) => atMost(value * 100, of * percent);

const read = (out, one, arm) => {
  const folder = armFolder(out, one, arm);
  return { one, arm, result: readOptional(join(folder, "result.json")), grade: readOptional(join(folder, "grade.json")) };
};

const armRow = ({ one, arm, result, grade }) => {
  if (!result) return [one.id, arm.name, "no result", ...Array(10).fill("")];
  const { outcome, minutes, cost, costIsComplete, tokens, checks, valid } = result;
  return [
    one.id, arm.name, outcome, minutes, `${costIsComplete ? "" : "over "}${cost.toFixed(2)}`, millions(tokens), shown(checks?.wide?.seconds),
    shown(grade?.blocking), shown(grade?.other), grade ? `${grade.criteriaMet.length}/${grade.criteriaTotal}` : "",
    passed(checks?.static), passed(checks?.wide), valid ? "yes" : "no",
  ];
};

const unfinished = (runs) => runs.filter(({ result }) => result.outcome !== "done").map(({ one, arm, result }) => `${one.id} ${arm.name}: ${result.outcome}`);
const names = (runs) => runs.map(({ one, arm }) => `${one.id} ${arm.name}`).join(", ");

const compared = (rule) => ({ fresh, old }) => {
  if (unfinished(fresh).length) return { holds: false, detail: unfinished(fresh).join(", ") };
  if (unfinished(old).length) return { missing: unfinished(old).join(", ") };
  const total = (runs) => ({ cost: sum(runs, ({ result }) => result.cost), minutes: sum(runs, ({ result }) => result.minutes) });
  const [now, before] = [total(fresh), total(old)];
  return { holds: rule(now, before), detail: `${before.cost.toFixed(2)} to ${now.cost.toFixed(2)} USD, ${before.minutes.toFixed(1)} to ${now.minutes.toFixed(1)} min` };
};
const graded = (rule) => ({ fresh, old }) => {
  const missing = [...fresh, ...old].filter(({ grade }) => !grade);
  return missing.length ? { missing: `no grade for ${names(missing)}` } : rule({ fresh, old });
};
const checked = (name) => ({ fresh }) => {
  const missing = fresh.filter(({ result }) => !result.checks?.[name]);
  if (missing.length) return { missing: `not run for ${names(missing)}` };
  const failing = fresh.filter(({ result }) => result.checks[name].exit !== 0);
  return { holds: !failing.length, detail: names(failing) };
};
const newArmOnly = (rule) => ({ fresh }) => graded(rule)({ fresh, old: [] });

const RULES = {
  noMoreBlocking: () => graded(({ fresh, old }) => {
    const [now, before] = [fresh, old].map((runs) => sum(runs, ({ grade }) => grade.blocking));
    return { holds: now <= before, detail: `${before} to ${now}` };
  }),
  criteria: () => graded(({ fresh, old }) => {
    const lost = fresh.flatMap(({ one, grade }, index) => old[index].grade.criteriaMet.filter((number) => !grade.criteriaMet.includes(number)).map((number) => `${one.id} criterion ${number}`));
    return { holds: !lost.length, detail: lost.join(", ") };
  }),
  static: () => checked("static"),
  wide: () => checked("wide"),
  cheaperPercent: (percent) => compared((now, before) => ["cost", "minutes"].some((key) => isAtMostPercent(now[key], 100 - percent, before[key]))),
  worsePercent: (percent) => compared((now, before) => ["cost", "minutes"].every((key) => isAtMostPercent(now[key], 100 + percent, before[key]))),
  everyFindingFixed: () => newArmOnly(({ fresh }) => {
    const open = fresh.filter(({ grade }) => grade.criteriaMet.length < grade.criteriaTotal);
    return { holds: !open.length, detail: open.map(({ one, grade }) => `${one.id}: ${grade.criteriaMet.length} of ${grade.criteriaTotal}`).join(", ") };
  }),
  noNewFinding: () => newArmOnly(({ fresh }) => {
    const found = sum(fresh, ({ grade }) => grade.blocking + grade.other);
    return { holds: found === 0, detail: `${found} real` };
  }),
  costCheaperPercent: (percent) => compared((now, before) => isAtMostPercent(now.cost, 100 - percent, before.cost)),
};

const verdictOf = (rule, runs) => {
  const both = [...runs.fresh, ...runs.old];
  const without = both.filter(({ result }) => !result);
  if (without.length) return [UNKNOWN, `no result for ${names(without)}`];
  const invalid = both.filter(({ result }) => !result.valid);
  if (invalid.length) return [UNKNOWN, `not valid: ${names(invalid)}`];
  const { missing, holds, detail } = rule(runs);
  return missing ? [UNKNOWN, missing] : [holds ? "pass" : "fail", shown(detail)];
};

const markSection = (mark, { settings, out }) => {
  const runsOf = (name) => mark.cases.map((id) => read(out, settings.cases.find((one) => one.id === id), settings.arms[name]));
  const runs = { fresh: runsOf(mark.new), old: runsOf(mark.against) };
  const rows = Object.entries(RULES)
    .filter(([key]) => mark[key])
    .map(([key, rule]) => [key, ...verdictOf(rule(mark[key]), runs)]);
  return `${mark.new} against ${mark.against}, over ${mark.cases.join(", ")}:\n\n${markdown(["mark", "verdict", "detail"], rows)}`;
};

export const table = ({ settings, out }) => {
  const runs = settings.cases.flatMap((one) => one.arms.map((name) => read(out, one, settings.arms[name])));
  const heads = ["case", "arm", "outcome", "minutes", "cost in USD", "tokens", "wide seconds", "blocking", "other", "criteria met", "static", "wide", "valid"];
  const reasons = runs.flatMap(({ one, arm, result }) => (result?.invalidReasons ?? []).map((reason) => `- ${one.id} ${arm.name} is not valid: ${reason}`));
  return [markdown(heads, runs.map(armRow)), ...(reasons.length ? [reasons.join("\n")] : []), ...settings.passMarks.map((mark) => markSection(mark, { settings, out }))].join("\n\n");
};

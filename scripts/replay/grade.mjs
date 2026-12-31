import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { publish, settingsWithout } from "./arms.mjs";
import { ReplayError, armFolder, criteriaOf, readOptional, sharedText } from "./cases.mjs";
import { checkOutAlone, removeFolder } from "./checkout.mjs";
import { pathRewriter } from "./paths.mjs";
import { runSession } from "./session.mjs";
import { spentIn } from "./transcript.mjs";

const text = { type: "string" };
const list = (properties, extra = {}) => ({ type: "array", items: { type: "object", properties, required: Object.keys(properties).filter((key) => key !== "sameAs"), additionalProperties: false }, ...extra });
const answer = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const FINDINGS = list({ severity: { enum: ["blocking", "minor"] }, file: text, line: { type: "integer" }, title: text, evidence: text });
const exactly = (count) => ({ minItems: count, maxItems: count });

const prompt = (name, values) =>
  readFileSync(join(import.meta.dirname, "prompts", `${name}.txt`), "utf8").replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);

export const shuffled = (items) => {
  const mixed = [...items];
  for (let last = mixed.length - 1; last > 0; last -= 1) {
    const other = Math.floor(Math.random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed;
};

const withoutAgent = (command) => {
  const at = command.indexOf("--agent");
  return at === -1 ? command : command.toSpliced(at, 2);
};

const groupsOf = (verdicts) => {
  const real = new Map(verdicts.filter((verdict) => verdict.real).map((verdict) => [verdict.index, verdict]));
  const groups = new Map([...real.keys()].map((index) => [index, new Set([index])]));
  for (const { index, sameAs } of real.values()) {
    if (!real.has(sameAs) || groups.get(index) === groups.get(sameAs)) continue;
    const joined = new Set([...groups.get(index), ...groups.get(sameAs)]);
    for (const member of joined) groups.set(member, joined);
  }
  return [...new Set(groups.values())].map((group) => ({ blocking: [...group].some((index) => real.get(index).blocking) }));
};

const requirementsOf = (one) => {
  if (!one.criteria) {
    return {
      part: { fixed: list({ finding: text, fixed: { type: "boolean" }, evidence: text }, { minItems: 1 }) },
      task: `The commits had to fix each finding below. In "fixed", give one entry for each finding, in this order, and say whether the code at HEAD fixes it.\n\n${sharedText(one, one.findings)}`,
      score: ({ fixed }) => ({ fixed, criteriaMet: fixed.flatMap((each, index) => (each.fixed ? [index + 1] : [])), criteriaTotal: fixed.length }),
    };
  }
  const wanted = criteriaOf(one);
  if (!wanted.length) throw new ReplayError(`${one.criteria} holds no "- [ ]" line`);
  const numbers = wanted.map((_, index) => index + 1);
  return {
    part: { criteria: list({ criterion: { type: "integer", minimum: 1, maximum: wanted.length }, met: { type: "boolean" }, evidence: text }, exactly(wanted.length)) },
    task: `In "criteria", give one entry for each acceptance criterion below, with its number, and say whether the code at HEAD meets it.\n\n${wanted.map((each, index) => `${index + 1}. ${each}`).join("\n")}`,
    score: ({ criteria }) => {
      const missing = numbers.filter((number) => !criteria.some(({ criterion }) => criterion === number));
      if (missing.length) throw new ReplayError(`the Spec review gave no answer on criterion ${missing.join(", ")}`);
      return { criteria, criteriaMet: numbers.filter((number) => criteria.every(({ criterion, met }) => criterion !== number || met)), criteriaTotal: wanted.length };
    },
  };
};

const gradeArm = async ({ settings, one, arm, out, work }) => {
  const result = readOptional(join(armFolder(out, one, arm), "result.json"));
  const checkout = armFolder(work, one, arm);
  if (!existsSync(checkout)) throw new ReplayError(`its checkout ${checkout} is gone`);
  const requirements = requirementsOf(one);
  const place = join(work, "review", randomBytes(4).toString("hex"));
  const [repo, spec, logs] = ["repo", "spec", "logs"].map((name) => join(place, name));
  checkOutAlone(repo, checkout, result.head, one.branch);
  mkdirSync(spec, { recursive: true });
  mkdirSync(logs);
  const rewrite = pathRewriter([[settings.source, repo]]);
  const specFiles = one.spec.map((path, index) => {
    const copy = join(spec, `${index + 1}-${basename(path)}`);
    writeFileSync(copy, rewrite(sharedText(one, path)));
    return `- ${copy}`;
  });
  const settingsFile = join(logs, "settings.json");
  writeFileSync(settingsFile, JSON.stringify(settingsWithout([...settings.hide, ...settings.otherPlugins, join(work, one.id), join(work, "plugins"), join(out, one.id)]), null, 1));

  const { model, effort, maxBudgetUsd, timeLimitMinutes } = settings.review;
  const [command, ...commandArgs] = withoutAgent(settings.command);
  let cost = 0;
  const ask = async (name, schema, input) => {
    const { outcome, events, errors } = await runSession({
      folder: logs, name, command, cwd: repo, env: settings.env, input, timeLimitMinutes, maxBudgetUsd,
      args: [...commandArgs, "--settings", settingsFile, "--add-dir", spec, "--model", model, "--effort", effort, "--json-schema", JSON.stringify(schema)],
    });
    cost += spentIn(events).cost;
    const given = events.findLast((event) => event.type === "result" && event.structured_output)?.structured_output;
    if (outcome !== "done" || !given) throw new ReplayError(`the ${name} review ${outcome === "done" ? "gave no findings list" : outcome}. ${errors}`);
    return given;
  };

  const values = {
    base: result.base,
    standards: one.standards.map((path) => `- ${path}`).join("\n"),
    spec: specFiles.join("\n"),
    requirements: rewrite(requirements.task),
  };
  const [standards, specAnswer] = await Promise.all([
    ask("standards", answer({ findings: FINDINGS }), prompt("standards", values)),
    ask("spec", answer({ findings: FINDINGS, ...requirements.part }), prompt("spec", values)),
  ]);
  const score = requirements.score(specAnswer);
  const findings = shuffled([...standards.findings.map((each) => ({ axis: "standards", ...each })), ...specAnswer.findings.map((each) => ({ axis: "spec", ...each }))]).map((each, index) => ({ index: index + 1, ...each }));

  const judge = async () => {
    const schema = answer({ verdicts: list({ index: { type: "integer" }, real: { type: "boolean" }, blocking: { type: "boolean" }, sameAs: { type: "integer" }, reason: text }, exactly(findings.length)) });
    const listed = findings.map(({ index, file, line, title, evidence }) => ({ index, file, line, title, evidence }));
    const { verdicts } = await ask("judge", schema, prompt("judge", { ...values, findings: JSON.stringify(listed, null, 1) }));
    const missing = findings.filter(({ index }) => !verdicts.some((verdict) => verdict.index === index));
    if (missing.length) throw new ReplayError(`the judge gave no verdict on finding ${missing.map(({ index }) => index).join(", ")}`);
    return verdicts;
  };
  const verdicts = findings.length ? await judge() : [];
  const groups = groupsOf(verdicts);
  const blocking = groups.filter((group) => group.blocking).length;
  const folder = armFolder(out, one, arm);
  removeFolder(join(folder, "review"));
  cpSync(logs, join(folder, "review"), { recursive: true });
  publish(folder, "grade.json", { blocking, other: groups.length - blocking, ...score, findings, verdicts, reviewCost: cost, model, effort });
  removeFolder(place);
  console.log(`${one.id} ${arm.name}: ${blocking} blocking, ${groups.length - blocking} other, ${score.criteriaMet.length} of ${score.criteriaTotal} met`);
};

export const isGraded = (out, one, arm) => existsSync(join(armFolder(out, one, arm), "grade.json"));

export const gradeArms = async ({ settings, cases, out, work }) => {
  const waiting = cases.flatMap((one) => one.arms.map((arm) => ({ settings, one, arm, out, work }))).filter(({ one, arm }) => !isGraded(out, one, arm));
  const failures = [];
  for (const each of shuffled(waiting)) {
    const name = `${each.one.id} ${each.arm.name}`;
    try {
      if (!readOptional(join(armFolder(out, each.one, each.arm), "result.json"))) throw new ReplayError("it has no result yet");
      await gradeArm(each);
    } catch (error) {
      failures.push(`${name} was not graded: ${error.message}`);
    }
  }
  if (failures.length) throw new ReplayError(failures.join("\n"));
};

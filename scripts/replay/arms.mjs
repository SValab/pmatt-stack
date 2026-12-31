import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { git } from "../../skills/multi-machine/scripts/shell.mjs";
import { ReplayError, armFolder, readOptional, textOf } from "./cases.mjs";
import { checkOutPlugin, fullCommit, makeCheckout, removeFolder } from "./checkout.mjs";
import { PLUGIN, denyRules, pathRewriter, slashes } from "./paths.mjs";
import { runSession, runShellLine } from "./session.mjs";
import { watchSurroundings } from "./surroundings.mjs";
import { lastResult, proofs, spentIn, testRunsIn } from "./transcript.mjs";

const GATE = join(import.meta.dirname, "..", "..", "skills", "implement-spec", "scripts", "heavy-gate.mjs");
const GENERATED = /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|[^/]+\.lock|openapi\.json)$/;
const CHECKS = ["static", "wide"];
const TAIL_LINES = 40;

export const publish = (folder, name, value) => {
  writeFileSync(join(folder, `${name}.part`), JSON.stringify(value, null, 1));
  renameSync(join(folder, `${name}.part`), join(folder, name));
};

export const settingsWithout = (folders) => ({
  enabledPlugins: { [`${PLUGIN}@${PLUGIN}`]: false },
  permissions: { deny: [...new Set(folders)].flatMap(denyRules) },
});

const minutesOf = (ms) => Math.round(ms / 600) / 100;
const lines = (text) => text.split("\n").filter(Boolean);

const setUp = async ({ settings, one, arm, out, work }) => {
  const [checkout, folder] = [armFolder(work, one, arm), armFolder(out, one, arm)];
  removeFolder(folder);
  mkdirSync(folder, { recursive: true });
  const { source } = settings;
  const plugin = checkOutPlugin(work, settings.plugin.source, arm.plugin);
  const pluginNames = [settings.plugin.source, ...settings.plugin.namedAs];
  const rewrite = pathRewriter([...pluginNames.map((name) => [name, plugin]), [source, checkout]]);
  const { base, history } = makeCheckout({ checkout, source, commit: one.commit, branch: one.branch, files: [...one.files, ...arm.files], rewrite });
  if (settings.prepare) {
    const { exit, timedOut } = await runShellLine({ folder, name: "prepare", line: settings.prepare, cwd: checkout, env: settings.env, timeLimitMs: one.timeLimitMinutes * 60_000 });
    if (exit !== 0) throw new ReplayError(`prepare ${timedOut ? "timed out" : `ended with ${exit}`} in ${checkout}. Its output is in ${folder}`);
  }
  const siblings = settings.cases.find(({ id }) => id === one.id).arms.filter((name) => name !== arm.name).map((name) => armFolder(work, one, { name }));
  const pluginFolders = readdirSync(join(work, "plugins")).map((name) => join(work, "plugins", name));
  return {
    arm, one, settings, checkout, folder, plugin, base, history,
    pluginSha: fullCommit(settings.plugin.source, arm.plugin),
    brief: rewrite(textOf(one.brief)),
    hidden: [...settings.hide, ...siblings, join(out, one.id)],
    otherPlugins: [...settings.otherPlugins, ...pluginFolders.filter((each) => each !== plugin)],
  };
};

const workDone = (checkout, base) => {
  const files = lines(git(["diff", "--numstat", "--no-renames", base, "HEAD"], checkout))
    .map((line) => line.split("\t"))
    .filter(([, , path]) => !GENERATED.test(path));
  return {
    head: git(["rev-parse", "HEAD"], checkout),
    commits: lines(git(["log", "--reverse", "--format=%h %s", `${base}..HEAD`], checkout)).map((line) => ({ sha: line.split(" ")[0], subject: line.slice(line.indexOf(" ") + 1) })),
    diff: { files: files.length, lines: files.reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0) },
    uncommitted: lines(git(["status", "--porcelain"], checkout)).map((line) => line.trim()),
  };
};

const build = async (prepared) => {
  const { settings, one, arm, checkout, folder, plugin, base, history, pluginSha, brief, hidden, otherPlugins } = prepared;
  const [command, ...commandArgs] = settings.command;
  const settingsFile = join(folder, "settings.json");
  writeFileSync(settingsFile, JSON.stringify(settingsWithout([...hidden, ...otherPlugins]), null, 1));
  let treePid;
  const stopWatching = watchSurroundings({ seconds: settings.sampleSeconds, checkout, treePid: () => treePid });
  const { outcome, events, usedMs, waitedMs, errors } = await runSession({
    folder, name: "transcript", command, cwd: checkout, env: settings.env, input: brief,
    args: [
      ...commandArgs, "--plugin-dir", plugin, "--settings", settingsFile, "--forward-subagent-text",
      ...(arm.model ? ["--model", arm.model] : []), ...(arm.effort ? ["--effort", arm.effort] : []),
    ],
    timeLimitMinutes: one.timeLimitMinutes, maxBudgetUsd: one.maxBudgetUsd,
    onStart: (pid) => { treePid = pid; },
  });
  const surroundings = await stopWatching();
  const last = lastResult(events);
  publish(folder, "result.json", {
    outcome,
    plugin: pluginSha, model: arm.model, effort: arm.effort, base,
    minutes: minutesOf(usedMs), limitMinutes: minutesOf(waitedMs),
    ...spentIn(events), costIsComplete: Boolean(last) && outcome !== "timed out",
    ...workDone(checkout, base),
    testRuns: testRunsIn(events),
    final: last?.result ?? errors,
    surroundings: { ...surroundings, armsBeside: prepared.beside },
    history,
    ...proofs({ events, checkout, plugin, commit: pluginSha, otherPlugins, hidden }),
  });
  console.log(`${one.id} ${arm.name}: ${outcome} in ${minutesOf(usedMs)} min`);
};

const check = async ({ settings, one, arm, out, work }) => {
  const [checkout, folder] = [armFolder(work, one, arm), armFolder(out, one, arm)];
  const result = readOptional(join(folder, "result.json"));
  const missing = CHECKS.filter((name) => settings[name] && !result?.checks?.[name]);
  if (!result || !missing.length) return;
  if (!existsSync(checkout)) throw new ReplayError(`The checks of ${one.id} ${arm.name} are missing, and so is its checkout ${checkout}`);
  if (git(["status", "--porcelain"], checkout)) git(["stash", "push", "-q", "--include-untracked"], checkout);
  for (const name of missing) {
    const { exit, timedOut, ms, output } = await runShellLine({
      folder, name, line: settings[name], cwd: checkout,
      env: { ...settings.env, BASE: result.base, GATE: slashes(GATE) }, timeLimitMs: one.timeLimitMinutes * 60_000,
    });
    const seconds = Math.round(ms / 1000);
    result.checks = { ...result.checks, [name]: { exit: timedOut ? null : exit, timedOut, seconds, tail: output.split("\n").slice(-TAIL_LINES).join("\n") } };
    publish(folder, "result.json", result);
    console.log(`${one.id} ${arm.name}: ${name} ${exit === 0 ? "passed" : "failed"} in ${seconds} s`);
  }
};

export const hasResult = (out, one, arm) => existsSync(join(armFolder(out, one, arm), "result.json"));

export const runArms = async ({ settings, cases, out, work }) => {
  for (const one of cases) {
    const all = one.arms.map((arm) => ({ settings, one, arm, out, work }));
    const ready = [];
    for (const each of all) if (!hasResult(out, one, each.arm)) ready.push(await setUp(each));
    const builds = await Promise.allSettled(ready.map((prepared) => build({ ...prepared, beside: ready.filter((other) => other !== prepared).map(({ arm }) => arm.name) })));
    const broken = builds.find(({ status }) => status === "rejected");
    if (broken) throw broken.reason;
    for (const each of all) await check(each);
  }
};

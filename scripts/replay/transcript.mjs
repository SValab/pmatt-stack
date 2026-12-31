import { readFileSync } from "node:fs";
import { pluginCommit } from "../../skills/multi-machine/scripts/plugin-commit.mjs";
import { PLUGIN, isSameFolder, mentions, spellOut } from "./paths.mjs";

export const eventsIn = (log) =>
  readFileSync(log, "utf8").split("\n").flatMap((line) => {
    try {
      return line ? [JSON.parse(line)] : [];
    } catch {
      return [];
    }
  });

const TOKEN_KINDS = { input: "inputTokens", output: "outputTokens", cacheRead: "cacheReadInputTokens", cacheWrite: "cacheCreationInputTokens" };

// Each result event holds the running total of its session, sub-agents and earlier resumes included.
export const spentIn = (events) => {
  const last = events.findLast(({ type, total_cost_usd: cost }) => type === "result" && cost > 0);
  const models = Object.values(last?.modelUsage ?? {});
  const tokens = Object.fromEntries(Object.entries(TOKEN_KINDS).map(([kind, field]) => [kind, models.reduce((sum, usage) => sum + (usage[field] ?? 0), 0)]));
  return { cost: last?.total_cost_usd ?? 0, tokens };
};

export const lastResult = (events) => events.findLast(({ type }) => type === "result");

const blocksOf = ({ message }) => (Array.isArray(message?.content) ? message.content : typeof message?.content === "string" ? [{ type: "text", text: message.content }] : []);

const callsIn = (events) => {
  const failed = new Map();
  for (const event of events.filter(({ type }) => type === "user")) {
    for (const block of blocksOf(event)) if (block.type === "tool_result") failed.set(block.tool_use_id, Boolean(block.is_error));
  }
  return events
    .filter(({ type }) => type === "assistant")
    .flatMap((event) => blocksOf(event).filter(({ type }) => type === "tool_use").map(({ id, name, input }) => ({ tool: name, input: input ?? {}, bySubagent: Boolean(event.parent_tool_use_id), failed: failed.get(id) ?? false })));
};

const TEST_RUNS = [
  ["slice", /\bslice\.mjs\b/],
  ["tryBreaks", /\btry-breaks\.mjs\b/],
  ["check", /\b(?:pnpm|npm|yarn)\s+(?:run\s+)?check\b/],
  ["tests", /\bvitest\b|\bnode\s+(?:\S+\s+)*--test\b|\b(?:pnpm|npm|yarn)\s+(?:-\S+\s+)*(?:run\s+)?test\b/],
];
const ONLY_NAMES_IT = /^\s*(?:rg|grep|cat|sed|head|tail|ls|git|echo|find|wc|Get-Content|Select-String)\b/;

export const testRunsIn = (events) => {
  const counts = { tests: 0, check: 0, slice: 0, tryBreaks: 0 };
  for (const { tool, input } of callsIn(events)) {
    if (!["Bash", "PowerShell"].includes(tool)) continue;
    for (const part of String(input.command ?? "").split(/&&|\|\||[;|\n]/)) {
      const kind = !ONLY_NAMES_IT.test(part) && TEST_RUNS.find(([, runs]) => runs.test(part))?.[0];
      if (kind) counts[kind] += 1;
    }
  }
  return counts;
};

const withoutWrittenText = ({ content, old_string: before, new_string: after, edits, ...input }) => input;

const STARTS_A_SUBAGENT = ["Agent", "Task"];

const namingCalls = (events, folders, cwd) =>
  callsIn(events).filter(({ tool }) => !STARTS_A_SUBAGENT.includes(tool)).flatMap((call) => {
    const text = spellOut(JSON.stringify(withoutWrittenText(call.input)), cwd);
    const folder = folders.find((each) => mentions(text, each));
    return folder ? [{ folder, tool: call.tool, bySubagent: call.bySubagent, failed: call.failed, input: JSON.stringify(call.input).slice(0, 500) }] : [];
  });

const skillFolders = (events) =>
  events
    .filter(({ type }) => type === "user")
    .flatMap(blocksOf)
    .flatMap(({ text }) => [...(text ?? "").matchAll(/^Base directory for this skill: (.+?)\s*$/gm)].map(([, folder]) => folder));

const commitAt = (folder) => {
  try {
    return pluginCommit(folder);
  } catch {
    return undefined;
  }
};

export const proofs = ({ events, checkout, plugin, commit, otherPlugins, hidden }) => {
  const starts = events.filter(({ type, subtype }) => type === "system" && subtype === "init");
  const loaded = [...new Set(starts.map(({ plugins }) => plugins?.find(({ name }) => name === PLUGIN)?.path ?? "none"))];
  const loadedCommit = commitAt(plugin);
  const otherCalls = namingCalls(events, otherPlugins, checkout);
  const otherSkills = [...new Set(skillFolders(events))].filter((folder) => otherPlugins.some((other) => mentions(folder, other)));
  const hiddenCalls = namingCalls(events, hidden, checkout);
  const worked = (calls) => calls.filter(({ failed }) => !failed);
  const reasons = [
    ...(loaded.length ? [] : ["the session never started"]),
    ...loaded.filter((path) => !isSameFolder(path, plugin)).map((path) => `the session loaded the plugin from ${path}`),
    ...(loadedCommit && commit.startsWith(loadedCommit) ? [] : [`the arm's plugin is at ${loadedCommit}, not at ${commit}`]),
    ...otherSkills.map((folder) => `a skill came from ${folder}`),
    ...worked(otherCalls).map(({ tool, input }) => `${tool} reached another copy of the plugin: ${input}`),
    ...worked(hiddenCalls).map(({ tool, input }) => `${tool} reached a hidden folder: ${input}`),
  ];
  return { valid: reasons.length === 0, invalidReasons: reasons, pluginProof: { loaded, commit: loadedCommit, otherSkills, otherCalls }, leakProof: hiddenCalls };
};

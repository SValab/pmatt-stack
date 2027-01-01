import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const usage = "usage: node scorecard.mjs <settings.json> [--json <file>] [--compare <plugin a> <plugin b>]";
const wideRunFiles = 100;
const jobsToShowAQuarterLessCost = 11;

const minutes = (milliseconds) => milliseconds / 60_000;
const rounded = (number, digits = 1) => (number === null ? null : Number(number.toFixed(digits)));
const count = (text, pattern) => (text.match(pattern) ?? []).length;
const blockingMarks = (text) => count(text, /\[\**blocking/gi);
const plain = (text) => text.replace(/\x1b\[[0-9;]*m/g, "");
const partsOf = (entry) => (Array.isArray(entry.message?.content) ? entry.message.content : []);
const textOf = (content) => (typeof content === "string" ? content : Array.isArray(content) ? content.map((part) => part.text ?? "").join("\n") : "");
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined);

// node:readline also splits at U+2028, which a JSON string may hold unescaped.
async function* entriesOf(file) {
  let rest = "";
  const parsed = function* (lines) {
    for (const line of lines) {
      try {
        if (line) yield JSON.parse(line);
      } catch (problem) {
        if (!(problem instanceof SyntaxError)) throw problem;
      }
    }
  };
  for await (const chunk of createReadStream(file, "utf8")) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop();
    yield* parsed(lines);
  }
  yield* parsed([rest]);
}

export const costOf = ({ input, cacheRead, cacheWrite5m, cacheWrite1h, output }) => input + 0.05 * cacheRead + 1.25 * cacheWrite5m + 2 * cacheWrite1h + 5 * output;

const tokensOf = (usage) => {
  const cacheWrite1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    input: usage.input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheWrite5m: (usage.cache_creation_input_tokens ?? 0) - cacheWrite1h,
    cacheWrite1h,
    output: usage.output_tokens ?? 0,
  };
};

const tokenCounter = () => {
  const byMessage = new Map();
  return {
    add: ({ type, message }) => {
      if (type !== "assistant" || !message?.usage || message.model === "<synthetic>") return;
      const tokens = tokensOf(message.usage);
      const earlier = byMessage.get(message.id);
      if (!earlier || costOf(tokens) >= costOf(earlier)) byMessage.set(message.id, tokens);
    },
    total: () => {
      const total = tokensOf({});
      for (const tokens of byMessage.values()) for (const kind of Object.keys(total)) total[kind] += tokens[kind];
      return total;
    },
  };
};

const testScript = /\b(?:pnpm|npm|yarn)\s+(?:run\s+)?tests?(?![\w:-])/;

const testKindsIn = (command, projectKinds) => {
  const kinds = [
    ["wide", (/vitest/.test(command) || testScript.test(command)) && /--changed\b|\bvitest related\b/.test(command)],
    ["slice", /slice\.mjs/.test(command) && /\s(red|green)\b/.test(command)],
    ["breaks", /try-breaks\.mjs/.test(command) && /\s--\s/.test(command)],
    ...Object.entries(projectKinds).map(([kind, pattern]) => [kind, new RegExp(pattern).test(command)]),
  ].filter(([, isIn]) => isIn);
  const names = kinds.map(([kind]) => kind);
  const wrapsVitest = names.some((kind) => ["wide", "slice", "breaks"].includes(kind));
  return !wrapsVitest && (/\bvitest (run|--)/.test(command) || testScript.test(command)) ? ["named", ...names] : names;
};

const logFilesOf = (command) =>
  [...command.matchAll(/(?:>|\btee)\s*["']?([^\s"'&;|<>()]+)/g)].map(([, path]) => basename(path)).filter((name) => /\w\.\w+$/.test(name)).map((name) => new RegExp(name.split(/\$\{?\w+\}?/).map(((part) => part.replace(/[^\w]/g, (mark) => `\\${mark}`))).join("[\\w*?$\\[\\]{},]*")));

const testLog = (projectKinds) => {
  const commands = new Map();
  const runs = [];
  const breaks = new Set();
  const seenSummaries = new Set();

  const addRun = (command, kind) => {
    const run = { kind, summaries: [], exit: { seconds: 0, failed: false }, shards: [], shardCount: null };
    runs.push(run);
    (command.runs[kind] ??= []).push(run);
    return run;
  };

  const start = (id, text, at) => {
    const kinds = testKindsIn(text, projectKinds);
    if (!kinds.length) return;
    const wideChecks = [...text.matchAll(/["']([\w-]+)=[^"']*--changed\b/g)].map(([, name]) => name);
    const command = { id, at, kinds, wideChecks, runs: {}, logs: logFilesOf(text), loopsOverShards: /--shard[= ]["']?\$/.test(text), task: null, isDone: false };
    commands.set(id, command);
    const shards = [...text.matchAll(/--shard[= ](\d+)\/(\d+)/g)];
    const lastWide = runs.findLast(({ kind }) => kind === "wide");
    const goesOnWithLastWide = shards.length > 0 && shards.every(([, shard, of]) => lastWide?.shardCount === of && !lastWide.shards.includes(shard));
    for (const kind of kinds) {
      if (kind === "wide" && goesOnWithLastWide) command.runs.wide = [lastWide];
      else addRun(command, kind);
    }
    if (kinds.includes("wide") && shards.length) {
      const [wide] = command.runs.wide;
      wide.shardCount = shards[0][2];
      wide.shards.push(...shards.map(([, shard]) => shard));
    }
  };

  const commandBehind = (id, input) =>
    commands.get(id) ?? [...commands.values()].findLast(({ task, logs }) => (task && input.includes(task)) || logs.some((log) => log.test(input)));

  const isUnread = (run) => run.summaries.length === 0;
  const runFor = (command, { files, isLinked }) => {
    const { wide, slice, named, breaks: breakRuns } = command.runs;
    if (files >= wideRunFiles) return wide?.[0] ?? runs.findLast((run) => run.kind === "wide" && isUnread(run)) ?? addRun(command, "wide");
    const kind = slice ? "slice" : "named";
    if (command.runs[kind]) return command.runs[kind].find(isUnread) ?? addRun(command, kind);
    return isLinked && !breakRuns ? wide?.[0] : undefined;
  };

  const readSummaries = (body, command) => {
    const seenHere = new Map();
    for (const [, line, files, seconds] of body.matchAll(/Test Files\s+([^\n]*?)\((\d+)\)(?:(?:(?!Test Files)[\s\S])*?Duration\s+([\d.]+)s)?/g)) {
      const source = command ?? (seconds ? [...commands.values()].at(-1) : undefined);
      if (!source) continue;
      const summary = `${line}(${files}) ${seconds ?? source.id}`;
      const nth = source.loopsOverShards && !seconds ? (seenHere.get(summary) ?? 0) : 0;
      seenHere.set(summary, nth + 1);
      if (seenSummaries.has(`${summary} ${nth}`)) continue;
      seenSummaries.add(`${summary} ${nth}`);
      runFor(source, { files: Number(files), isLinked: Boolean(command) })?.summaries.push({ files: Number(files), seconds: Number(seconds ?? 0), failed: /\bfailed\b/.test(line) });
    }
  };

  const readBreaks = (body, command) => {
    const wereTried = [...commands.values()].some(({ kinds }) => kinds.includes("breaks"));
    if (command?.kinds.includes("breaks") || (wereTried && /^(caught|survived): /m.test(body))) for (const [line] of body.matchAll(/^(caught|survived|wrong failure|timed out|error): .*/gm)) breaks.add(line);
  };

  const readDigest = (body, command) => {
    const wide = command?.runs.wide?.[0];
    if (!wide) return;
    for (const [, outcome, name, seconds] of body.matchAll(/^([a-z ]+): ([\w-]+), (\d+) s(?:,|$)/gm)) if (command.wideChecks.includes(name)) wide.exit = { seconds: Number(seconds), failed: outcome !== "pass" };
  };

  const read = ({ id, input = "", body }) => {
    const command = commandBehind(id, input);
    readDigest(body, command);
    readSummaries(body, command);
    readBreaks(body, command);
  };

  const end = (id, { at, failed }) => {
    const command = commands.get(id);
    if (!command || command.isDone) return;
    command.isDone = true;
    if (command.kinds.length > 1 || command.wideChecks.length) return;
    const [run] = Object.values(command.runs).flat();
    run.exit = { seconds: run.exit.seconds + (at - command.at) / 1000, failed: run.exit.failed || failed };
  };

  return {
    start,
    read,
    end,
    goesOn: (id, task) => {
      if (commands.has(id)) commands.get(id).task = task;
    },
    totals: () => {
      const byKind = {};
      for (const { kind, summaries, exit } of runs) {
        const total = (byKind[kind] ??= { runs: 0, files: 0, seconds: 0, failed: 0 });
        total.runs++;
        for (const { files } of summaries) total.files += files;
        const shown = summaries.reduce((sum, { seconds }) => sum + seconds, 0);
        total.seconds += Math.round(shown || exit.seconds);
        total.failed += Number(summaries.length ? summaries.some(({ failed }) => failed) : exit.failed);
      }
      return byKind;
    },
    breaks: () => Object.fromEntries(Object.entries(Object.groupBy(breaks, (line) => line.split(":")[0])).map(([result, lines]) => [result, lines.length])),
  };
};

const slotCounter = () => {
  let held = 0;
  let taken = 0;
  return {
    read: (command) => {
      if (!/slot\.mjs/.test(command)) return;
      for (const [, action, extra] of command.matchAll(/\b(acquire|release)\s+\w+(?:[ \t]+(--spare|["']?[$\d][^\s;&|)]*))?/g)) {
        if (action === "release") held = extra ? Math.max(0, held - 1) : 0;
        else if (held === 0 || extra === "--spare") {
          held++;
          taken++;
        }
      }
    },
    taken: () => taken,
  };
};

const isFirstEdit = ({ name, input }) => {
  if (["Edit", "Write"].includes(name)) return !/\.scratch\b/.test(input.file_path ?? "");
  const command = input.command ?? "";
  return /slice\.mjs/.test(command) && /(slice\.mjs["']?|\$\{?\w+\}?["']?)\s+start\b/.test(command);
};

const isDenial = (part, body) => Boolean(part.is_error) && !body.startsWith("Exit code") && /hook error:|permission[^\n]{0,120}denied|denied by|haven't granted/i.test(body.slice(0, 400));

const scoreSessions = async (sessions, projectKinds) => {
  const tokens = tokenCounter();
  const tests = testLog(projectKinds);
  const slots = slotCounter();
  const uses = new Map();
  const gateWaits = new Set();
  const score = { compactions: 0, merges: 0, conflicts: 0, denied: 0 };
  let first, last, limitedSince, edit;
  let limited = 0;
  let characters = 0;

  const readUse = (part, at) => {
    uses.set(part.id, part);
    const command = String(part.input.command ?? "");
    slots.read(command);
    if (/\bgit\s+(?:-\S+\s+\S+\s+)*merge\b(?!-|\s+--(?:abort|continue|quit))/.test(command)) score.merges++;
    tests.start(part.id, command, at);
    if (isFirstEdit(part)) edit ??= { at, characters, limited };
  };

  const readResult = (part, at) => {
    const body = plain(textOf(part.content));
    const input = Object.values(uses.get(part.tool_use_id)?.input ?? {}).join(" ");
    characters += textOf(part.content).length;
    score.conflicts += count(body, /^CONFLICT/gm);
    score.denied += Number(isDenial(part, body));
    for (const [line] of body.matchAll(/heavy-gate: took .* after [1-9]\d* s/g)) gateWaits.add(line);
    tests.read({ id: part.tool_use_id, input, body });
    const task = body.match(/running in (?:the )?background with ID: (\w+)/i)?.[1];
    if (task) tests.goesOn(part.tool_use_id, task);
    else tests.end(part.tool_use_id, { at, failed: Boolean(part.is_error) });
  };

  const readNotice = (text, at) => {
    const id = text.match(/<tool-use-id>([\w-]+)</)?.[1];
    if (!id) return;
    tests.read({ id, body: plain(text) });
    const status = text.match(/<status>(\w+)/)?.[1];
    if (status) tests.end(id, { at, failed: status === "failed" });
  };

  for (const { file } of sessions)
    for await (const entry of entriesOf(file)) {
      if (entry.type === "system" && entry.subtype === "compact_boundary") score.compactions++;
      const at = Date.parse(entry.timestamp);
      if (Number.isNaN(at)) continue;
      if (entry.type === "queue-operation") readNotice(String(entry.content ?? ""), at);
      if (entry.type !== "user" && entry.type !== "assistant") continue;
      first ??= at;
      last = at;
      if (entry.type === "user") {
        readNotice(textOf(entry.message?.content), at);
        for (const part of partsOf(entry)) if (part.type === "tool_result") readResult(part, at);
        continue;
      }
      if (entry.message?.model === "<synthetic>") {
        if (/limit/i.test(textOf(entry.message.content))) limitedSince ??= at;
        continue;
      }
      if (limitedSince !== undefined) limited += at - limitedSince;
      limitedSince = undefined;
      tokens.add(entry);
      for (const part of partsOf(entry)) if (part.type === "tool_use") readUse(part, at);
    }
  if (limitedSince !== undefined) limited += last - limitedSince;

  const ownReviews = [];
  for (const { file } of sessions) {
    const folder = join(file.replace(/\.jsonl$/, ""), "subagents");
    const agents = existsSync(folder) ? readdirSync(folder, { recursive: true }).filter((name) => /agent-[^/\\]*\.jsonl$/.test(name)) : [];
    for (const agent of agents) {
      const { description = "" } = readJson(join(folder, agent.replace(/\.jsonl$/, ".meta.json"))) ?? {};
      let lastText = "";
      let report;
      for await (const entry of entriesOf(join(folder, agent))) {
        tokens.add(entry);
        if (entry.type !== "assistant") continue;
        lastText = textOf(entry.message?.content).trim() || lastText;
        for (const part of partsOf(entry)) if (part.type === "tool_use" && part.name === "SubagentHandback") report = String(part.input.message);
      }
      if (/review|standards|spec\b/i.test(description)) ownReviews.push(blockingMarks(report ?? lastText));
    }
  }

  const total = tokens.total();
  const testRuns = tests.totals();
  return {
    started: new Date(first).toISOString(),
    ended: new Date(last).toISOString(),
    minutes: rounded(minutes(last - first - limited)),
    limitMinutes: rounded(minutes(limited)),
    cost: rounded(costOf(total) / 1e6, 3),
    tokens: total,
    readBeforeEdit: edit ? rounded(edit.characters / 1000) : null,
    readTotal: rounded(characters / 1000),
    minutesBeforeEdit: edit ? rounded(minutes(edit.at - first - edit.limited)) : null,
    testRuns,
    wideRunsFailed: testRuns.wide?.failed ?? 0,
    gateMinutes: rounded(minutes([...gateWaits].reduce((sum, line) => sum + 1000 * Number(line.match(/after (\d+) s/)[1]), 0))),
    breaks: tests.breaks(),
    slotsTaken: slots.taken(),
    ownReviewBlocking: ownReviews.length ? ownReviews.reduce((sum, marks) => sum + marks, 0) : null,
    ...score,
  };
};

const jobAtTopOf = async (file) => {
  let start;
  for await (const entry of entriesOf(file)) {
    if (entry.type !== "user" && entry.type !== "assistant") continue;
    start ??= Date.parse(entry.timestamp) || undefined;
    const text = entry.type === "user" ? textOf(entry.message?.content) : "";
    if (text.trim()) return { job: text.match(/# Job ([\w-]+)/)?.[1], file, start };
  }
  return {};
};

const findSessions = async (transcripts, since) => {
  const sessions = [];
  for (const { folder, name } of transcripts)
    for (const project of readdirSync(folder, { withFileTypes: true })) {
      if (!project.isDirectory() || !new RegExp(name, "i").test(project.name)) continue;
      for (const file of readdirSync(join(folder, project.name)).filter((entry) => entry.endsWith(".jsonl"))) {
        const path = join(folder, project.name, file);
        if (statSync(path).mtimeMs < since) continue;
        const session = await jobAtTopOf(path);
        if (session.job && session.start) sessions.push(session);
      }
    }
  return sessions.sort((a, b) => a.start - b.start);
};

const shortCommit = (plugin) => (/^[0-9a-f]{7,40}$/.test(plugin) ? plugin.slice(0, 7) : plugin);

const pluginByTime = (versions, startOf) => {
  const covers = ({ until }) => {
    if (until === undefined) return () => true;
    if (startOf.has(until)) return (start) => start <= startOf.get(until);
    if (/^\d{4}-\d\d-\d\dT/.test(until)) return (start) => start < Date.parse(until);
    throw new Error(`versions: "${until}" is neither an ISO time nor a job in these transcripts`);
  };
  const ranges = versions.map((version) => ({ plugin: version.plugin, covers: covers(version) }));
  return (start) => ranges.find((range) => range.covers(start))?.plugin;
};

export const scoreJobs = async ({ transcripts, jobs, jobPattern, versions = [], findings, since = "1970-01-01T00:00:00Z", testKinds = {} }) => {
  const from = Date.parse(since);
  const byJob = Map.groupBy(await findSessions(transcripts, from), ({ job }) => job);
  const startOf = new Map([...byJob].map(([job, [{ start }]]) => [job, start]));
  const pluginAt = pluginByTime(versions, startOf);
  const scores = [];
  for (const [job, sessions] of byJob) {
    if (startOf.get(job) < from) continue;
    const { phase = null, role = null, ticket = null } = job.match(new RegExp(jobPattern))?.groups ?? {};
    const order = readJson(join(jobs, job, "job.json"));
    const result = readJson(join(jobs, job, "out", "result.json"));
    const plugin = result?.plugin ?? order?.plugin ?? pluginAt(startOf.get(job));
    const findingsFile = findings?.replace(/\{(phase|ticket)\}/g, (_, key) => ({ phase, ticket })[key]);
    scores.push({
      job,
      phase,
      role,
      ticket,
      plugin: plugin ? shortCommit(plugin) : null,
      finished: Boolean(result) || !order,
      ...(await scoreSessions(sessions, testKinds)),
      reviewBlocking: findingsFile && existsSync(findingsFile) ? blockingMarks(readFileSync(findingsFile, "utf8")) : null,
    });
  }
  return scores;
};

export const median = (numbers) => {
  const sorted = numbers.filter((number) => number !== null && number !== undefined).sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length ? (sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2) : null;
};

const measures = {
  Minutes: ({ minutes }) => minutes,
  "Limit min": ({ limitMinutes }) => limitMinutes,
  "Cost M": ({ cost }) => cost,
  "Output K tokens": ({ tokens }) => tokens.output / 1000,
  "Read before edit K": ({ readBeforeEdit }) => readBeforeEdit,
  "Read K": ({ readTotal }) => readTotal,
  "Min before edit": ({ minutesBeforeEdit }) => minutesBeforeEdit,
  Compactions: ({ compactions }) => compactions,
  "Wide runs": ({ testRuns }) => testRuns.wide?.runs ?? 0,
  "Wide run files": ({ testRuns }) => testRuns.wide?.files ?? 0,
  "Wide run min": ({ testRuns }) => (testRuns.wide?.seconds ?? 0) / 60,
  "Wide runs failed": ({ wideRunsFailed }) => wideRunsFailed,
  "Gate min": ({ gateMinutes }) => gateMinutes,
  Merges: ({ merges }) => merges,
  Conflicts: ({ conflicts }) => conflicts,
  "Breaks caught": ({ breaks }) => breaks.caught ?? 0,
  "Slots taken": ({ slotsTaken }) => slotsTaken,
  "Own review blocking": ({ ownReviewBlocking }) => ownReviewBlocking,
  "Review blocking": ({ reviewBlocking }) => reviewBlocking,
  Denied: ({ denied }) => denied,
};

const tableRow = (cells) => `| ${cells.join(" | ")} |`;
const cell = (number) => (number === null ? "" : rounded(number, Math.abs(number) < 10 ? 2 : 0));
const counted = (scores) => scores.filter(({ finished, role }) => finished && role);

export const mediansByRoleAndPlugin = (scores) => {
  const groups = Map.groupBy(counted(scores), ({ role, plugin }) => `${role} ${plugin ?? "unknown"}`);
  const rows = [...groups.values()].map((group) => ({ role: group[0].role, plugin: group[0].plugin ?? "unknown", jobs: group.length, medians: Object.values(measures).map((measure) => median(group.map(measure))) }));
  return [
    tableRow(["Role", "Plugin", "Jobs", ...Object.keys(measures)]),
    tableRow(["---", "---", "---:", ...Object.keys(measures).map(() => "---:")]),
    ...rows.toSorted((a, b) => a.role.localeCompare(b.role)).map(({ role, plugin, jobs, medians }) => tableRow([role, plugin, jobs, ...medians.map(cell)])),
  ].join("\n");
};

export const compareVersions = (scores, a, b) => {
  const [pluginA, pluginB] = [a, b].map(shortCommit);
  const ofPlugin = (group, plugin) => group.filter((score) => score.plugin === plugin);
  return [...Map.groupBy(counted(scores), ({ role }) => role)]
    .map(([role, group]) => ({ role, before: ofPlugin(group, pluginA), after: ofPlugin(group, pluginB) }))
    .filter(({ before, after }) => before.length && after.length)
    .map(({ role, before, after }) => ({
      role,
      jobs: [before.length, after.length],
      canShowAQuarterLessCost: Math.min(before.length, after.length) >= jobsToShowAQuarterLessCost,
      rows: Object.entries(measures).map(([name, measure]) => {
        const [was, is] = [before, after].map((jobs) => median(jobs.map(measure)));
        return { name, was, is, percent: was && is !== null ? Math.round((100 * (is - was)) / was) : null };
      }),
    }));
};

const comparisonText = (scores, a, b) => {
  const roles = compareVersions(scores, a, b);
  if (!roles.length) return `No role has finished jobs of both ${a} and ${b}.`;
  return roles
    .map(({ role, jobs, canShowAQuarterLessCost, rows }) =>
      [
        `### ${role}: ${a} (${jobs[0]} jobs) and ${b} (${jobs[1]} jobs)`,
        "",
        tableRow(["Median", a, b, "Difference"]),
        tableRow(["---", "---:", "---:", "---:"]),
        ...rows.map(({ name, was, is, percent }) => tableRow([name, cell(was), cell(is), percent === null ? "" : `${percent > 0 ? "+" : ""}${percent}%`])),
        ...(canShowAQuarterLessCost ? [] : ["", `Fewer than ${jobsToShowAQuarterLessCost} jobs per version cannot show a 25% cut in cost.`]),
      ].join("\n"),
    )
    .join("\n\n");
};

const main = async () => {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { json: { type: "string" }, compare: { type: "boolean" } } });
  const [settingsFile, a, b] = positionals;
  if (!settingsFile || positionals.length !== (values.compare ? 3 : 1)) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  const scores = await scoreJobs(JSON.parse(readFileSync(settingsFile, "utf8")));
  if (values.json) writeFileSync(values.json, scores.map((score) => `${JSON.stringify(score)}\n`).join(""));
  console.log(values.compare ? comparisonText(scores, a, b) : mediansByRoleAndPlugin(scores));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

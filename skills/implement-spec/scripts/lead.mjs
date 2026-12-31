import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { posix, resolve } from "node:path";
import { parseArgs } from "node:util";
import { pluginCommit } from "../../multi-machine/scripts/plugin-commit.mjs";
import { FACTS_FILE, projectOf } from "../../multi-machine/scripts/project.mjs";
import { bash } from "../../multi-machine/scripts/shell.mjs";
import { proofGaps } from "./proof-gaps.mjs";

const USAGE = `usage: node lead.mjs <spec folder> <command>, in any folder of the project or in a linked worktree of it. <spec folder> and
       every other relative path start at the project folder, the one that holds docs/agents/machines.md.
  send <implementer|fixer|verifier> <job> <ticket> <machine> [--from <ref>] [--needs <slot> | --may-use <slot>]
       [--simple] [--stuck <time>] [--file <path>]... [--with <branch>]... [--without <path or branch>]...
                         writes the brief, logs the agent, and runs the job. On the lead's own machine it makes the worktree.
                         --simple is for a fixer whose findings are only wording, test-seam rows, and tidying: it runs on
                         "simpleFixModel" of lead.json, when that is set
  resume <stopped job> <new job> [the flags of send]
                         sends a stopped job again, to the same machine and branch
  take <job>             prints the digest of a finished job, logs its state, and logs the review of an implementer's work
  merge <ticket>... [--passed <sha>]
                         merges the reviewed ticket branches in this order, and finishes the batch
  note <file>            appends each block of the file, which starts with "@@ <path in the spec folder>", to its target
  close <text>           closes each merged ticket whose criteria are all ticked, with <text> at the end of its comment
Run send, resume, and merge as background commands: their exit is the wake-up.`;

class LeadError extends Error {}
const slashes = (path) => path.replaceAll("\\", "/");
const scripts = slashes(import.meta.dirname);
const here = slashes(process.cwd());
const home = projectOf(here);
const ROLES = {
  implementer: { task: "implement ticket", part: "Your part is one ticket, finished and proved, with the smallest change that meets it.", stuck: "+3h" },
  fixer: { task: "fix the review findings of ticket", part: "Your part fixes what the review of one ticket found, with the smallest change.", stuck: "+2h" },
  verifier: { stuck: "+4h" },
};
const NOT_SENT = "not sent";
const CONFLICT = 3;
const LONGEST_COMMENTS = 9000;

const [specFolder, command, ...rest] = process.argv.slice(2);
const spec = slashes(specFolder ?? "").replace(/\/$/, "");
const at = (path) => `${home}/${spec}/${path}`;
const readIfThere = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);
const read = (path) => readIfThere(at(path)) ?? fail(`no file ${at(path)}`);
const fail = (message) => {
  throw new LeadError(message);
};

const runNode = (script, args, options = {}) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", windowsHide: true, ...options });
const runLog = (...args) => {
  const run = runNode(`${scripts}/run-log.mjs`, [at("run-log.md"), ...args]);
  if (run.status !== 0) fail(run.stderr.trim());
  return run.stdout.trim();
};
const git = (cwd, ...args) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true });
  return { ok: run.status === 0, out: `${run.stdout}${run.stderr}`.trim() };
};
const gitValue = (cwd, ...args) => {
  const { ok, out } = git(cwd, ...args);
  return ok ? out : fail(`git ${args.join(" ")}: ${out}`);
};

const settingsOf = () => ({ repo: ".", brief: [], files: [], with: [], without: [], ...JSON.parse(read("lead.json")) });
const factsOfMachines = () => {
  const block = /```json\r?\n([\s\S]*?)```/.exec(readFileSync(`${home}/${FACTS_FILE}`, "utf8"));
  return block ? JSON.parse(block[1]) : fail(`no json block in ${home}/${FACTS_FILE}`);
};
const integrationBranch = () => {
  const named = (key) => read("run-log.md").split(/\r?\n/).find((line) => line.startsWith(`- ${key}: `))?.slice(key.length + 4).match(/^`?([^\s,`]+)/)?.[1];
  return named(`Integration branch (${settingsOf().repo})`) ?? named("Integration branch") ?? fail(`no "- Integration branch:" line in ${spec}/run-log.md`);
};
const hasBranch = (repo, branch) => git(posix.join(home, repo), "show-ref", "--verify", "-q", `refs/heads/${branch}`).ok;
const ticketFile = (ticket) => readdirSync(at("issues")).find((name) => name.startsWith(`${ticket}-`) && name.endsWith(".md"));
const branchOf = (ticket) => `${integrationBranch()}-${ticketFile(ticket)?.replace(/\.md$/, "") ?? ticket}`;
const localDate = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const agentOf = (id) => {
  const run = runNode(`${scripts}/run-log.mjs`, [at("run-log.md"), "agent", id]);
  return run.status === 0 ? JSON.parse(run.stdout) : undefined;
};

const variablesOf = (facts, machine) => ({ ...facts.env, ...machine.env });
const ticketBrief = ({ role, job, ticket, file, facts, machine, branch, integration, settings, slot }) => {
  const { task, part } = ROLES[role];
  const root = machine.hub ?? home;
  const there = `${root}/${spec}`;
  const title = read(`issues/${file}`).split(/\r?\n/)[0].replace(/^# /, "");
  const extra = readIfThere(at(`extra/${role === "fixer" ? `fix-${ticket}` : ticket}.md`));
  if (role === "fixer" && !extra) fail(`write the review's findings to ${spec}/extra/fix-${ticket}.md first`);
  const cited = runLog("rules");
  return [
    `# Job ${job}: ${task} ${title}`,
    `${settings.goal} ${part}`,
    `Follow \`${scripts.replace(/scripts$/, "references")}/${role}.md\`.`,
    [
      `- Ticket: \`${there}/issues/${file}\``,
      `- Spec: \`${there}/spec.md\``,
      `- Notes: \`${there}/notes/\``,
      `- Integration branch: \`${integration}\`. Your branch: \`${branch}\`, in \`${posix.join(root, ".worktrees", settings.repo, branch)}\``,
      ...(machine.ssh ? [] : [`- Report: \`${there}/reports/${job}.md\``]),
      ...settings.brief,
    ].join("\n"),
    slot
      ? `You may use one \`${slot}\` on this machine, once the rest of your work is done and committed. Prove the criteria there that only the running app can show, and compare each new view with its design.`
      : "Start no shared resource and no app. Leave each criterion that only the running app can show to the lead, and list it under `## Comments`.",
    ...(machine.ssh
      ? []
      : [
          [
            `Before you start anything outside your worktree, read "Limits on each machine" in \`${home}/docs/agents/machines.md\`.`,
            ...Object.entries(variablesOf(facts, machine)).map(([name, value]) => `Run \`export ${name}='${value}'\` first in every shell.`),
          ].join("\n"),
        ]),
    ...(role === "implementer" && cited !== "none" ? [`Rules cited so far in the reviews:\n\n${cited}`] : []),
    ...(extra ? [extra.trim()] : []),
  ].join("\n\n") + "\n";
};

const writeBrief = (job, text) => {
  const path = `briefs/${job}.md`;
  const old = readIfThere(at(path));
  if (old && !old.startsWith(`# Job ${job}: `)) fail(`${spec}/${path} holds a brief that this script did not write. Move its text to ${spec}/extra/, or take another job name`);
  mkdirSync(at("briefs"), { recursive: true });
  writeFileSync(at(path), text);
};

const logAgent = (id, role, ticket, branch, worktree, stuck) => {
  if (agentOf(id)?.State === NOT_SENT) runLog("set-state", id, "running");
  else runLog("add-agent", id, role, ticket, branch, worktree, stuck, pluginCommit());
};

const makeWorktree = (facts, machine, repo, branch, from) => {
  const tree = posix.join(home, ".worktrees", repo, branch);
  if (!existsSync(tree)) gitValue(posix.join(home, repo), "worktree", "add", "-q", tree, ...(from ? ["-b", branch, from] : [branch]));
  const { prepare } = facts.repos[repo];
  const run = prepare ? spawnSync(bash, ["-c", prepare], { cwd: tree, encoding: "utf8", windowsHide: true, env: { ...process.env, ...variablesOf(facts, machine) } }) : { status: 0 };
  if (run.status !== 0) fail(`"${prepare}" failed in ${tree}:\n${run.stdout}${run.stderr}`);
  return tree;
};

const refuseUsedName = (facts, job, ticket) => {
  const agent = agentOf(job);
  const isFree = !agent || (agent.State === NOT_SENT && agent.Ticket === ticket);
  if (!isFree || existsSync(`${home}/${facts.jobs}/${job}`)) fail(`the name ${job} is used. Give each job a new name`);
};

const machineNamed = (facts, wanted) => Object.keys(facts.machines).find((key) => key.toLowerCase() === wanted.toLowerCase()) ?? fail(`unknown machine ${wanted}`);

const slotIn = (file) => /^\*\*App slot:\*\* `?([\w-]+)/m.exec(read(`issues/${file}`))?.[1];
const modelFor = (role, flags, { simpleFixModel }) => {
  if (!flags.simple) return undefined;
  if (role !== "fixer") fail("--simple is only for a fixer");
  if (!simpleFixModel) console.log('"simpleFixModel" is not set in lead.json, so this fix runs on the usual model');
  return simpleFixModel;
};

const send = (role, job, ticket, machineName, flags) => {
  const facts = factsOfMachines();
  const name = machineNamed(facts, machineName);
  const machine = facts.machines[name];
  refuseUsedName(facts, job, ticket);
  const settings = settingsOf();
  const integration = integrationBranch();
  const file = ticketFile(ticket);
  const branch = branchOf(ticket);
  const model = modelFor(role, flags, settings);
  const slot = flags.needs ?? flags["may-use"] ?? (file && role === "implementer" ? slotIn(file) : undefined);
  if (file && ROLES[role].task) writeBrief(job, ticketBrief({ role, job, ticket, file, facts, machine, branch, integration, settings, slot }));
  else if (!existsSync(at(`briefs/${job}.md`))) fail(`write the brief to ${spec}/briefs/${job}.md first: this script writes only the briefs of implementers and fixers of a ticket in ${spec}/issues`);
  return run({ facts, name, settings, integration, role, job, ticket, branch, flags: { ...flags, model } });
};

const resume = (stopped, job, flags) => {
  const old = agentOf(stopped) ?? fail(`no agent ${stopped} in ${spec}/run-log.md`);
  const facts = factsOfMachines();
  const name = machineNamed(facts, old["Agent id"].split(":")[0]);
  refuseUsedName(facts, job, old.Ticket);
  const brief = read(`briefs/${stopped}.md`);
  const settings = settingsOf();
  const stoppedJob = readIfThere(`${home}/${facts.jobs}/${stopped}/job.json`);
  const from = flags.from ?? (stoppedJob && !hasBranch(settings.repo, old.Branch) ? JSON.parse(stoppedJob).code?.sha : undefined);
  writeBrief(job, `# Job ${job}: continue the stopped job ${stopped}

The session of job ${stopped} stopped in the middle of its work. Nothing was wrong with the work. Go on from where it stopped.

- Its commits and its uncommitted files are in your worktree. They are yours: keep them, and never reset, stash, or clean them away.
- Start with \`git log\` and \`git status\`, and read the whole diff since the branch started. Compare it with the criteria, and do only what is missing.
- A check counts only when you can see its result. Run it again when you cannot.
- The stopped job may have left a shared resource running. When you get a slot, first remove what is left in it.
- Commit early and often, so that another stop loses little.
- Where the brief below names a report or an evidence folder of ${stopped}, use ${job} in its place.

The brief of the stopped job follows.

${brief}`);
  runLog("set-state", old["Agent id"], "stopped");
  return run({ facts, name, settings, integration: integrationBranch(), role: old.Role, job, ticket: old.Ticket, branch: old.Branch, flags: { ...flags, from } });
};

const run = ({ facts, name, settings, integration, role, job, ticket, branch, flags }) => {
  const machine = facts.machines[name];
  const from = flags.from ?? (hasBranch(settings.repo, branch) ? undefined : integration);
  const tree = machine.ssh ? undefined : makeWorktree(facts, machine, settings.repo, branch, from);
  const id = `${name.toLowerCase()}:${job}`;
  logAgent(id, role, ticket, branch, `${name}:${posix.join(".worktrees", settings.repo, branch)}`, flags.stuck ?? ROLES[role].stuck);
  if (role === "fixer" && agentOf(`review-${ticket}`)) runLog("set-state", `review-${ticket}`, "done");
  if (tree) {
    console.log(`${tree} is ready. Start a subagent there${flags.model ? `, with model: "${flags.model}",` : ""} with the brief ${home}/${spec}/briefs/${job}.md`);
    return 0;
  }
  const each = (flag, values) => values.flatMap((value) => [flag, value]);
  const files = ["spec.md", "issues", "notes", "reports"].map((path) => `${spec}/${path}`).filter((path) => existsSync(`${home}/${path}`));
  const { status } = runNode(
    `${scripts}/../../multi-machine/scripts/machine.mjs`,
    [
      "run", name, job, "--brief", `${spec}/briefs/${job}.md`, "--repo", settings.repo, "--branch", branch,
      ...(from ? ["--from", from] : []), ...(flags.needs ? ["--needs", flags.needs] : []), ...(flags.model ? ["--model", flags.model] : []),
      ...each("--file", [...files, ...settings.files, ...(flags.file ?? [])]),
      ...each("--with", [integration, ...settings.with, ...(flags.with ?? [])]),
      ...each("--without", [...settings.without, ...(flags.without ?? [])]),
      "--collect", `${spec}/evidence/${job}`, "--report", `${spec}/reports/${job}.md`,
    ],
    { cwd: home, stdio: "inherit" },
  );
  if (status !== 0 && !existsSync(`${home}/${facts.jobs}/${job}`)) runLog("set-state", id, NOT_SENT);
  return status ?? 1;
};

const take = (job) => {
  const agent = agentOf(job) ?? fail(`no agent ${job} in ${spec}/run-log.md`);
  const { Role: role, Ticket: ticket, Branch: branch } = agent;
  const report = read(`reports/${job}.md`);
  const field = (name) => new RegExp(`^${name}:.*$`, "m").exec(report)?.[0];
  const section = (name) => report.split(new RegExp(`^## ${name}[ \\t]*\\r?$`, "m"))[1]?.split(/^## /m)[0].trim() ?? "";
  const comments = section("Comments");
  const { repo } = settingsOf();
  const integration = integrationBranch();
  const jobResult = readIfThere(`${home}/${factsOfMachines().jobs}/${job}/out/result.json`);
  const { ok = true, head, minutes, plugin, uncommitted, denied = [] } = jobResult ? JSON.parse(jobResult) : {};
  const state = !ok ? "failed" : /^Result: blocked/m.test(report) ? "blocked" : "done";
  const gaps = state === "done" && ROLES[role]?.task ? proofGaps(report, { needsTheField: role === "implementer" }) : [];
  if (head && !git(posix.join(home, repo), "merge-base", "--is-ancestor", head, branch).ok) fail(`${branch} lacks ${head.slice(0, 10)}, the last commit of ${job}. Merge refs/fetched/${job} into it, and take the job again`);
  if (!ok) console.log(`FAILED\n${report.slice(0, LONGEST_COMMENTS)}\n`);
  console.log(
    [
      ...["Result", "Checks", "Self-review"].map(field).filter(Boolean),
      ...(minutes === undefined ? [] : [`Minutes: ${minutes}`]),
      ...(plugin ? [`Plugin: ${plugin}`] : []),
      ...gaps,
      ...denied.map((text) => `DENIED ${text}`),
      ...(uncommitted ? [`UNCOMMITTED\n${uncommitted}`] : []),
      `\n## Done\n${section("Done").split("\n").filter((line) => line.startsWith("- ")).join("\n")}`,
      `\n## Comments\n${comments.slice(0, LONGEST_COMMENTS)}${comments.length > LONGEST_COMMENTS ? `\n(cut: read the rest in ${spec}/reports/${job}.md)` : ""}`,
      `\n## Commits\n${git(posix.join(home, repo), "log", "--oneline", `${integration}..${branch}`).out}`,
      git(posix.join(home, repo), "diff", "--shortstat", `${integration}...${branch}`).out,
    ].join("\n"),
  );
  runLog("set-state", agent["Agent id"], state);
  if (role === "implementer" && state === "done" && !agentOf(`review-${ticket}`)) runLog("add-agent", `review-${ticket}`, "reviewers", ticket, branch, posix.join(".worktrees", repo, branch), "+1h");
  return 0;
};

const worktrees = (repo) =>
  new Map(
    gitValue(repo, "worktree", "list", "--porcelain").split(/\n\n+/).flatMap((entry) => {
      const [, tree] = /^worktree (.+)$/m.exec(entry) ?? [];
      const [, branch] = /^branch refs\/heads\/(.+)$/m.exec(entry) ?? [];
      return branch ? [[branch, tree]] : [];
    }),
  );

const merge = (...args) => {
  const tickets = args.slice(0, -1);
  const { passed } = args.at(-1);
  const facts = factsOfMachines();
  const leadMachine = Object.values(facts.machines).find(({ ssh }) => !ssh);
  const trees = worktrees(posix.join(home, settingsOf().repo));
  const treeOf = (branch) => trees.get(branch) ?? fail(`no worktree on branch ${branch}`);
  const integration = integrationBranch();
  const batch = tickets.map((ticket) => ({ ticket, branch: branchOf(ticket), tree: treeOf(branchOf(ticket)) }));
  for (const { branch, tree } of [{ branch: integration, tree: treeOf(integration) }, ...batch]) {
    const changed = gitValue(tree, "status", "--porcelain");
    if (changed) fail(`${branch} has uncommitted work:\n${changed}`);
  }
  const inIntegration = { cwd: treeOf(integration), stdio: "inherit", env: { ...process.env, ...variablesOf(facts, leadMachine) } };
  const isMerged = ({ branch }) => git(inIntegration.cwd, "merge-base", "--is-ancestor", branch, "HEAD").ok;
  const toMerge = batch.filter((entry) => !isMerged(entry));
  const mergeTicket = (...words) => runNode(`${scripts}/merge-ticket.mjs`, words, inIntegration).status ?? 1;
  const merged = toMerge.length ? mergeTicket("merge", ...toMerge.map(({ branch }) => branch)) : 0;
  if (merged !== 0 && merged !== CONFLICT) return merged;
  const toFinish = batch.filter(isMerged);
  if (!toFinish.length) return merged;
  return mergeTicket("finish", at("run-log.md"), ...toFinish.flatMap(({ ticket, branch, tree }) => [ticket, branch, tree]), ...(passed ? ["--passed", passed] : [])) || merged;
};

const note = (path) => {
  const file = resolve(home, path);
  const text = readIfThere(file) ?? fail(`no file ${file}`);
  const [above, ...marked] = text.replaceAll("\r\n", "\n").split(/^@@ /m);
  if (above.trim()) fail(`${file} holds text above its first "@@ " line, so no note was added`);
  const blocks = marked.map((block) => {
    const [target, ...lines] = block.split("\n");
    return { target: posix.normalize(slashes(target.trim())), body: lines.join("\n").trim() };
  });
  if (!blocks.length) fail(`${file} has no line that starts with "@@ "`);
  const wrong = blocks.find(({ target }) => target.startsWith("..") || posix.isAbsolute(target) || !statSync(at(target), { throwIfNoEntry: false })?.isFile());
  if (wrong) fail(`no file ${wrong.target} in ${spec}, so no note was added`);
  for (const { target, body } of blocks) {
    appendFileSync(at(target), `\n${body}\n`);
    console.log(`added to ${target}`);
  }
  return 0;
};

const close = (text) => {
  const merges = read("run-log.md").split(/^## Merges/m)[1]?.split(/^## /m)[0].split(/\r?\n/).map((line) => line.split("|").map((cell) => cell.trim())) ?? [];
  const integration = integrationBranch();
  for (const name of readdirSync(at("issues")).filter((file) => file.endsWith(".md")).sort()) {
    const ticket = read(`issues/${name}`);
    const number = name.split("-")[0];
    const [status, label, state] = /^(Status:|\*\*Status:\*\*) ([^\r\n]*)/m.exec(ticket) ?? [];
    if (state === "closed") continue;
    const sha = merges.findLast((cells) => cells[1] === number)?.[4];
    const open = !status ? "it has no status line" : !/^\s*[-*] \[[xX]\]/m.test(ticket) || /^\s*[-*] \[ \]/m.test(ticket) ? "not all its criteria are ticked" : !sha ? "the run log has no merge of it" : undefined;
    if (open) {
      console.log(`${number} stays open: ${open}`);
      continue;
    }
    const eol = ticket.includes("\r\n") ? "\r\n" : "\n";
    const heading = /^## Comments/m.test(ticket) ? [] : ["## Comments", ""];
    const closed = ticket.replace(status, () => `${label} closed`).trimEnd();
    writeFileSync(at(`issues/${name}`), [closed, "", ...heading, `${localDate()}. Closed: merged into \`${integration}\` in ${sha}. ${text}`, ""].join(eol));
    console.log(`${number} closed (${sha})`);
  }
  return 0;
};

const sendOptions = {
  from: { type: "string" }, needs: { type: "string" }, "may-use": { type: "string" }, stuck: { type: "string" },
  file: { type: "string", multiple: true }, with: { type: "string", multiple: true }, without: { type: "string", multiple: true },
};
const one = (args) => args.length === 1;
const COMMANDS = {
  send: { accepts: (args) => args.length === 4 && Object.hasOwn(ROLES, args[0]), options: { ...sendOptions, simple: { type: "boolean" } }, run: send },
  resume: { accepts: (args) => args.length === 2, options: sendOptions, run: resume },
  take: { accepts: one, run: take },
  merge: { accepts: (args) => args.length > 0, options: { passed: { type: "string" } }, run: merge },
  note: { accepts: one, run: note },
  close: { accepts: one, run: close },
};

try {
  const chosen = COMMANDS[command];
  const { values, positionals } = chosen ? parseArgs({ args: rest, allowPositionals: true, options: chosen.options ?? {} }) : {};
  if (!chosen?.accepts(positionals)) {
    console.error(USAGE);
    process.exit(2);
  }
  if (!home) fail(`no ${FACTS_FILE} in ${here} or above it`);
  process.exitCode = chosen.run(...positionals, values);
} catch (error) {
  if (!(error instanceof LeadError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}

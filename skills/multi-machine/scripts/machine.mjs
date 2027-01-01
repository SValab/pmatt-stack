import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { follow } from "./follow.mjs";
import { spread } from "./place.mjs";
import { pluginCommit } from "./plugin-commit.mjs";
import { FACTS_FILE, projectOf } from "./project.mjs";

const USAGE = `usage: node machine.mjs <command>, in any folder of the project or in a linked worktree of it. A relative path starts at
       the project folder, the one that holds docs/agents/machines.md.
  check [machine...]        cores, memory, running jobs, held slots, and each repo's commit
  place <ticket[:slot]>... --lead <job[:slot]>...
                            says which machine takes each ticket, by the facts file's "priority". Name the ticket to
                            start first first, and add the slot it needs, as in 28:stack. Give --lead once for each job
                            that runs on the lead now, or as "--lead none".
  run <machine> <job> --brief <file> [--repo <repo> --branch <branch> [--from <ref>]]
      [--file <hub path>]... [--collect <hub path>]... [--report <file>] [--needs <slot>] [--model <model>]
      [--with <branch>]... [--without <hub path or branch>]...
                            sends the job and starts it, when the machine has room. Over SSH it also waits and brings the work back.
                            For a relay machine it prints the message to send, and "wait" brings the work back.
                            It refuses a job when the worker lacks a file outside the repos, or your newest commit of a branch, named in
                            the brief or in a sent .md file that the brief names. --with also sends a branch, which is
                            lead/<branch> there. --without names a file or branch that the job does not need.
  wait <machine> <job> [--quiet <minutes>]
                            waits until the job ends, then brings back its branch, report, and files
  exec <machine|any> [--repo <repo>] [--from <ref>] [--needs <slot>] -- <command> [args...]
                            runs one command on the last commit of this checkout, in a worktree there that stays for the next
                            run, and ends with the command's exit code, or with 125 when the command gave no result. One argument
                            is a line for Bash. "any" takes the first worker with room, or else the lead's own machine.
  exec any [--repo <repo>] [--from <ref>] --part <name>=<line for Bash>...
                            runs the parts of one command at the same time, spread over the machines, all on the same commit. It
                            ends with the code of a part that failed, or else with 125 when a part gave no result.
  clean <machine> <job> [--worktree]
                            deletes a job folder there and here, and with --worktree also the branch and worktree there, and
                            the Docker images that the facts file's "images" names, once the job has come back
Run "run", "wait", and a long "exec" as background commands: their exit is the wake-up.`;
const DEFAULT_QUIET_MINUTES = 90;
const RETRY_MS = Number(process.env.MULTI_MACHINE_RETRY_MS ?? 30_000);
const TRIES_WITHOUT_ANSWER = 41;
const LONGEST_FAILED_LOGIN_MS = 60_000;
const LEASE_MS = Number(process.env.MULTI_MACHINE_LEASE_MS ?? 180_000);
const RECONNECT_MS = Math.min(RETRY_MS, 5000);

const scripts = import.meta.dirname;
const isExec = process.argv[2] === "exec";
const NO_RESULT = 125;
const fail = (message) => {
  console.error(isExec ? `exec: the command gave no result: ${message}` : message);
  process.exit(isExec ? NO_RESULT : 1);
};
process.on("uncaughtException", (error) => fail(error.message));
// Git can set these for a hook or for "rebase -x", and they override the folder that a git command runs in.
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR"]) delete process.env[name];
const git = (args, cwd, input) => {
  const run = spawnSync("git", args, { cwd, input, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(`git ${args.slice(0, 4).join(" ")}: ${run.stderr || run.error?.message}`);
  return run.stdout.trim();
};
const gitOk = (args, cwd) => spawnSync("git", args, { cwd, stdio: "ignore", windowsHide: true }).status === 0;
const commonGitFolder = (folder) => git(["rev-parse", "--path-format=absolute", "--git-common-dir"], folder);
const here = process.cwd().replaceAll("\\", "/");
const home = projectOf(here) ?? fail(`no ${FACTS_FILE} in ${here} or above it`);
const block = /```json\r?\n([\s\S]*?)```/.exec(readFileSync(join(home, FACTS_FILE), "utf8"));
if (!block) fail("docs/agents/machines.md has no json block");
const facts = JSON.parse(block[1]);

const machineNamed = (name) => {
  const found = Object.keys(facts.machines).find((key) => key.toLowerCase() === String(name).toLowerCase());
  if (!found) fail(`unknown machine ${name}. Known: ${Object.keys(facts.machines).join(", ")}`);
  const machine = { hub: home, slots: {}, ...facts.machines[found], name: found };
  return { ...machine, jobs: `${machine.hub}/${facts.jobs}` };
};

const [sshCommand, ...sshArgs] = JSON.parse(process.env.MULTI_MACHINE_SSH ?? '["ssh","-o","ConnectTimeout=15","-o","ServerAliveInterval=30","-o","LogLevel=ERROR"]');
const ssh = (machine, command, input) => {
  const run = spawnSync(sshCommand, [...sshArgs, machine.ssh, command], { input, windowsHide: true, maxBuffer: 1 << 30 });
  return { status: run.status, out: run.stdout ?? Buffer.alloc(0), error: `${run.stderr ?? ""}${run.error?.message ?? ""}`.trim() };
};
const ask = (machine, request) => {
  const argument = Buffer.from(JSON.stringify(request)).toString("base64");
  const program = readFileSync(join(scripts, "remote.mjs"));
  const run = machine.ssh
    ? ssh(machine, `node --input-type=module - ${argument}`, program)
    : (() => { const local = spawnSync(process.execPath, ["--input-type=module", "-", argument], { input: program, windowsHide: true }); return { out: local.stdout, error: `${local.stderr}` }; })();
  try {
    return JSON.parse(run.out.toString("utf8"));
  } catch {
    return { error: `no answer from ${machine.name}: ${run.error || run.out}` };
  }
};

const check = (names) => {
  const repos = facts.repos ?? {};
  for (const name of names.length ? names : Object.keys(facts.machines)) {
    const machine = machineNamed(name);
    const answer = ask(machine, { action: "check", jobs: machine.jobs, repos: Object.fromEntries(Object.keys(repos).map((repo) => [repo, `${machine.hub}/${repo}`])) });
    if (answer.error) {
      console.log(`${machine.name}: ${answer.error}`);
      process.exitCode = 1;
      continue;
    }
    console.log(`${machine.name}: ${answer.cores} cores, ${answer.freeGB} of ${answer.memoryGB} GB memory free, ${answer.diskGB} GB disk free, up to ${machine.maxJobs} jobs`);
    for (const job of answer.jobs) console.log(`  job ${job.name}: ${job.state}, ${job.limit ? `at its usage limit until ${clock(job.limit)}` : `last output ${job.quiet} min ago`}`);
    for (const slot of answer.slots) console.log(`  slot ${slot}`);
    for (const [repo, tip] of Object.entries(answer.repos)) console.log(`  ${repo} at ${tip}`);
  }
};

const clock = (time) => new Date(time).toTimeString().slice(0, 5);

const refuseWithoutRoom = (machine) => {
  const { noRoom } = withRoom(machine);
  if (noRoom) fail(`${machine.name} takes no job now: ${noRoom}`);
};

const withRoom = (machine, leadJobs) => {
  const { error, cores = 0, memoryGB = 0, freeGB, jobs = [] } = ask(machine, { action: "check", jobs: machine.jobs, repos: {} });
  const running = leadJobs ? [...leadJobs, ...jobs.filter((job) => job.isCommand && job.state === "running")] : jobs.filter(({ state }) => state !== "died");
  const { maxJobs, minFreeGB = 0 } = machine;
  const limited = !isExec && jobs.find(({ state, limit }) => state === "running" && limit);
  let noRoom = error;
  if (limited) noRoom = `${limited.name} is at the usage limit until ${clock(limited.limit)}`;
  else if (!error && running.length >= maxJobs) noRoom = `it runs ${running.length} of ${maxJobs} jobs (${running.map(({ name }) => name).join(", ")})`;
  else if (freeGB < minFreeGB) noRoom = `${freeGB} GB of memory free, and a job needs ${minFreeGB}`;
  return { ...machine, cores, memoryGB, running, noRoom };
};

const jobFrom = (text) => {
  const [name, needs] = text.split(":");
  return { name, needs };
};

const inPriority = () => {
  const names = Object.keys(facts.machines);
  const { priority } = facts;
  if (!priority) fail('docs/agents/machines.md has no "priority". Ask the user in which order the machines take tickets: the exact order, or "any" for the highest specs first. Then add it to the json block.');
  if (priority !== "any" && String([...priority].sort()) !== String(names.toSorted())) fail(`"priority" in docs/agents/machines.md must be "any", or name each of ${names.join(", ")} once`);
  return priority === "any" ? names : priority;
};
const bySpecs = (machines) => machines.sort((a, b) => b.cores - a.cores || b.memoryGB - a.memoryGB);

const place = (tickets, leadJobs) => {
  const shared = [...new Set(Object.values(facts.machines).flatMap(({ slots }) => Object.keys(slots ?? {})))];
  const unknown = [...tickets, ...leadJobs].find(({ needs }) => needs && !shared.includes(needs));
  if (unknown) fail(`${unknown.name} needs ${unknown.needs}, and no machine shares it. Shared: ${shared.join(", ") || "nothing"}`);
  const machines = inPriority().map((name) => {
    const machine = machineNamed(name);
    return withRoom(machine, machine.ssh ? undefined : leadJobs);
  });
  if (facts.priority === "any") bySpecs(machines);
  console.log(`priority: ${machines.map(({ name }) => name).join(", ")}`);
  for (const { job, machine } of spread(machines.filter(({ noRoom }) => !noRoom), tickets)) console.log(`${job} -> ${machine ?? "waits"}`);
  for (const { name, noRoom } of machines) if (noRoom) console.log(`${name} gets none: ${noRoom}`);
};

const bundleFor = (machine, repo, tips, file) => {
  const there = ssh(machine, `git -C ${machine.hub}/${repo} show-ref`);
  if (there.status !== 0) throw new Error(`cannot read ${repo} on ${machine.name}: ${there.error}`);
  const refs = [...new Set(there.out.toString("utf8").split("\n").map((line) => line.split(" ")[0].trim()).filter(Boolean))];
  const known = git(["cat-file", "--batch-check"], `${home}/${repo}`, `${refs.join("\n")}\n`).split("\n").filter((line) => / commit /.test(line)).map((line) => line.split(" ")[0]);
  const without = known.map((commit) => `^${commit}`).join("\n");
  if (!git(["rev-list", "--max-count=1", "--stdin"], `${home}/${repo}`, `${Object.values(tips).join("\n")}\n${without}\n`)) return;
  for (const [ref, sha] of Object.entries(tips)) git(["update-ref", ref, sha], `${home}/${repo}`);
  try {
    git(["bundle", "create", "-q", file, "--stdin"], `${home}/${repo}`, `${Object.keys(tips).join("\n")}\n${without}\n`);
  } finally {
    for (const ref of Object.keys(tips)) git(["update-ref", "-d", ref], `${home}/${repo}`);
  }
};

const hubPath = (path) => {
  const inside = relative(home, resolve(home, path)).replaceAll("\\", "/");
  if (inside.startsWith("..") || isAbsolute(inside)) fail(`${path} is outside ${home}`);
  return inside;
};

const namesIn = (file) => [...readFileSync(file, "utf8").matchAll(/[^\s`"'()<>[\]|,;*]+/g)].map(([word]) => word.replaceAll("\\", "/").replace(/#.*$|(:\d+(-\d+)?)?[.:!?]*$/, ""));
const isFile = (path) => statSync(join(home, path), { throwIfNoEntry: false })?.isFile() ?? false;

const refuseWhatItLacks = (machine, brief, { repo, branch, with: others = [], without = [] }, files) => {
  const repos = Object.keys(facts.repos ?? {}).filter((name) => name !== ".");
  const elsewhere = [facts.jobs, ".worktrees", ...repos].map((folder) => `${folder}/`);
  const outsideRepos = (word) => {
    const path = [home, machine.hub].reduce((rest, root) => (rest.startsWith(`${root}/`) ? rest.slice(root.length + 1) : rest), word);
    if (!path.includes("/") || isAbsolute(path) || /(^|\/)(\.\.|node_modules)\//.test(path) || elsewhere.some((folder) => path.startsWith(folder))) return [];
    return isFile(path) ? [path] : [];
  };
  const sent = (path) => files.some((file) => path === file || path.startsWith(`${file.replace(/\/$/, "")}/`));
  const named = namesIn(brief);
  const read = named.flatMap(outsideRepos).filter((path) => path.endsWith(".md") && sent(path));
  const words = new Set([...named, ...[...new Set(read)].flatMap((path) => namesIn(join(home, path)))]);
  const paths = [...new Set([...words].flatMap(outsideRepos))].filter((path) => !sent(path) && !without.includes(path));
  const tracked = new Set(paths.length && gitOk(["rev-parse"], home) ? git(["ls-files", "--", ...paths], home).split("\n") : []);
  const branches = repo ? git(["for-each-ref", "--format=%(refname:lstrip=2) at %(objectname)", "refs/heads"], `${home}/${repo}`).split("\n").filter((tip) => {
    const [name] = tip.split(" ");
    return /[^a-z]/i.test(name) && words.has(name) && ![branch, ...others, ...without].includes(name);
  }) : [];
  const there = ask(machine, { action: "has", hub: machine.hub, paths: paths.filter((path) => !tracked.has(path)), repo: repo && `${machine.hub}/${repo}` });
  if (there.error) fail(there.error);
  const lacks = [...there.absent, ...branches.filter((tip) => !there.branches.includes(tip)).map((tip) => `branch ${tip.slice(0, -30)}`)];
  if (lacks.length) fail(`${machine.name} lacks what the brief or a sent file names:\n${lacks.map((name) => `  ${name}`).join("\n")}\nSend a file with --file and a branch with --with, or pass --without <path or branch> for each one that the job does not need.`);
};

const ship = (machine, given) => {
  const paths = [...new Set(given)].filter((path, _, all) => !all.some((folder) => path.startsWith(`${folder}/`)));
  const pack = spawnSync("tar", ["-cf", "-", ...paths], { cwd: home, maxBuffer: 1 << 30, windowsHide: true });
  if (pack.status !== 0) throw new Error(`tar: ${pack.stderr}`);
  const unpack = ssh(machine, `tar -xf - -C ${machine.hub}`, pack.stdout);
  if (unpack.status !== 0) throw new Error(`cannot unpack on ${machine.name}: ${unpack.error}`);
};

const send = (machine, name, options) => {
  if (!/^[\w.-]+$/.test(name ?? "")) fail("a job name holds only letters, digits, dots, dashes, and underscores");
  if (!options.brief) fail(USAGE);
  const brief = resolve(home, options.brief);
  const folder = `${home}/${facts.jobs}/${name}`;
  if (existsSync(folder)) fail(`${folder} exists. Give each job a new name.`);
  const there = `${machine.jobs}/${name}`;
  const collect = (options.collect ?? []).map(hubPath);
  const files = ["docs/agents/machines.md", ...(options.file ?? [])].map(hubPath);
  const absent = files.find((path) => !existsSync(join(home, path)));
  if (absent) fail(`${absent} does not exist in ${home}`);
  let code;
  const tipOf = (ref) => git(["rev-parse", "--verify", `${ref}^{commit}`], `${home}/${options.repo}`);
  if (options.repo) {
    const repo = facts.repos?.[options.repo];
    if (!repo || !options.branch) fail(`--repo needs --branch and one of: ${Object.keys(facts.repos ?? {}).join(", ")}`);
    if (/^exec-\d+$/i.test(options.branch)) fail(`exec keeps its own worktree under the name ${options.branch}. Give the branch another name`);
    code = {
      repo: `${machine.hub}/${options.repo}`,
      branch: options.branch,
      worktree: `${machine.hub}/.worktrees/${options.repo}/${options.branch}`,
      sha: tipOf(options.from ?? options.branch),
      others: Object.fromEntries((options.with ?? []).map((name) => [name, tipOf(name)])),
      prepare: repo.prepare,
    };
  }
  refuseWhatItLacks(machine, brief, options, files);
  mkdirSync(folder, { recursive: true });
  if (code) {
    const others = Object.entries(code.others).map(([other, sha]) => [`refs/sent/${name}/others/${other}`, sha]);
    bundleFor(machine, options.repo, Object.fromEntries([[`refs/sent/${name}/tip`, code.sha], ...others]), `${folder}/send.bundle`);
  }
  for (const script of ["run-job.mjs", "run-claude.mjs", "process-tree.mjs", "in-job.ps1", "shell.mjs", "plugin-commit.mjs", "slot.mjs", "keep-branch.sh"]) copyFileSync(join(scripts, script), join(folder, script));
  const job = { name, machine: machine.name, hub: machine.hub, claude: options.model ? [...facts.claude, "--model", options.model] : facts.claude, collect, needs: options.needs, slots: machine.slots, env: { ...facts.env, ...machine.env }, code, plugin: pluginCommit(), lead: { repo: options.repo, report: options.report } };
  writeFileSync(join(folder, "job.json"), JSON.stringify(job, null, 1));
  const wholeBrief = [
    readFileSync(join(scripts, "..", "references", "worker.md"), "utf8").trim(),
    "## This job",
    [
      `- Machine: ${machine.name}. Job: \`${name}\`. Lead: ${hostname()}.`,
      code ? `- Worktree: \`${code.worktree}\`, on branch \`${code.branch}\`, which starts at ${code.sha.slice(0, 10)}. Its packages are installed, and you start in it.` : "- This job has no worktree of its own.",
      `- Project folder: \`${machine.hub}\`. It holds the files that git ignores, such as \`.scratch/\` and \`docs/agents/machines.md\`. Open those there, by their full path.`,
      ...Object.entries(code?.others ?? {}).map(([other, sha]) => `- The lead's branch \`${other}\` is here as \`lead/${other}\`, at ${sha.slice(0, 10)}.`),
      `- Report: \`${there}/report.md\``,
      ...Object.entries(machine.slots).map(([resource, count]) => `- Shared here: ${count} \`${resource}\`. Take one with \`node ${there}/slot.mjs acquire ${resource}\`, and give it back with \`release\`.${count > 1 ? " Add \`--spare\` for a second one, which you get only while it is free." : ""}`),
      ...(collect.length ? [`- Also brought back to the lead: ${collect.map((path) => `\`${machine.hub}/${path}\``).join(", ")}`] : []),
    ].join("\n"),
    readFileSync(brief, "utf8").trim(),
  ].join("\n\n");
  writeFileSync(join(folder, "brief.md"), `${wholeBrief}\n`);
  ship(machine, [`${facts.jobs}/${name}`, ...files]);
  return `node ${there}/run-job.mjs`;
};

const takeBranch = (job, folder, head) => {
  const repo = `${home}/${job.lead.repo}`;
  const { branch } = job.code;
  const worktree = `${home}/.worktrees/${job.lead.repo}/${branch}`;
  if (existsSync(`${folder}/out/back.bundle`)) git(["fetch", "-q", `${folder}/out/back.bundle`, `+refs/heads/${branch}:refs/fetched/${job.name}`], repo);
  if (existsSync(worktree)) git(["merge", "-q", "--ff-only", head], worktree);
  else if (!gitOk(["show-ref", "--verify", "-q", `refs/heads/${branch}`], repo)) git(["worktree", "add", "-q", "-b", branch, worktree, head], repo);
  else {
    git(["worktree", "add", "-q", worktree, branch], repo);
    git(["merge", "-q", "--ff-only", head], worktree);
  }
  if (gitOk(["show-ref", "--verify", "-q", `refs/fetched/${job.name}`], repo)) git(["update-ref", "-d", `refs/fetched/${job.name}`], repo);
  return `${git(["log", "--oneline", `${job.code.sha}..${head}`], repo) || "no new commits"}\nin ${worktree}`;
};

const bringBack = (machine, name) => {
  const folder = `${home}/${facts.jobs}/${name}`;
  const job = JSON.parse(readFileSync(`${folder}/job.json`, "utf8"));
  const pack = ssh(machine, `tar -cf - -C ${machine.hub} ${facts.jobs}/${name}/out`);
  if (pack.status !== 0) throw new Error(`cannot fetch ${name} from ${machine.name}: ${pack.error}`);
  const unpack = spawnSync("tar", ["-xf", "-"], { cwd: home, input: pack.out, windowsHide: true });
  if (unpack.status !== 0) throw new Error(`tar: ${unpack.stderr}`);
  const result = JSON.parse(readFileSync(`${folder}/out/result.json`, "utf8"));
  for (const path of job.collect) if (existsSync(`${folder}/out/files/${path}`)) cpSync(`${folder}/out/files/${path}`, join(home, path), { recursive: true });
  const report = existsSync(`${folder}/out/report.md`) ? readFileSync(`${folder}/out/report.md`, "utf8") : result.text;
  if (job.lead.report) {
    const file = resolve(home, job.lead.report);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, report);
  }
  console.log(`${name} on ${machine.name}: ${result.ok ? "done" : "FAILED"} in ${result.minutes} min`);
  if (result.plugin) console.log(`plugin ${result.plugin} there, ${job.plugin} here when it was sent`);
  for (const denial of result.denied) console.log(`DENIED ${denial}`);
  if (result.closed) console.log(`CLOSED on ${machine.name}: the session gave its report, and a command that it started still ran. The job ended both`);
  if (result.unguarded) console.log(`UNGUARDED on ${machine.name}: its Git has no "git hook list", so nothing kept this job from moving the branch of the main checkout there`);
  if (result.uncommitted) console.log(`UNCOMMITTED on ${machine.name}:\n${result.uncommitted}`);
  if (job.code && result.head) console.log(`branch ${job.code.branch}:\n${takeBranch(job, folder, result.head)}`);
  console.log(`\n${report}`);
  if (!result.ok) process.exitCode = 1;
};

const wait = (machine, name, quietMinutes) => {
  const folder = `${machine.jobs}/${name}`;
  let lost = 0;
  for (;;) {
    const asked = Date.now();
    const answer = ask(machine, { action: "wait", folder, quietMinutes });
    if (answer.state === "ended") return bringBack(machine, name);
    if (answer.state) {
      const reason = answer.quiet >= quietMinutes ? `, and has written nothing for ${answer.quiet} min` : "";
      fail(`${name} on ${machine.name}: ${answer.state}${reason}. Look at ${folder} there.`);
    }
    lost = Date.now() - asked > LONGEST_FAILED_LOGIN_MS ? 1 : lost + 1;
    if (lost >= TRIES_WITHOUT_ANSWER) fail(answer.error);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_MS);
  }
};

const imagesOf = (repo, worktree) => {
  const patterns = facts.repos?.[repo]?.images ?? [];
  const everyWorktree = patterns.find((pattern) => !pattern.includes("{worktree}"));
  if (everyWorktree) fail(`"images" in ${FACTS_FILE} holds ${everyWorktree}, which would remove images of other worktrees. Put {worktree} in it`);
  const tag = basename(worktree).toLowerCase().replace(/[^a-z0-9_.-]+/g, "-").replace(/^[.-]+/, "");
  return patterns.map((pattern) => pattern.replaceAll("{worktree}", tag));
};

const quote = (word) => `'${word.replaceAll("'", "'\\''")}'`;

const checkoutOf = (repo) => {
  const names = Object.keys(facts.repos ?? {});
  const common = gitOk(["rev-parse"], here) && commonGitFolder(here);
  const repoHere = names.find((name) => gitOk(["rev-parse"], `${home}/${name}`) && commonGitFolder(`${home}/${name}`) === common);
  const chosen = repo ?? repoHere;
  if (!names.includes(chosen)) fail(`run exec in a checkout of the repo, or give --repo one of: ${names.join(", ")}`);
  return { repo: chosen, checkout: chosen === repoHere ? here : `${home}/${chosen}` };
};

const commitToRun = (checkout, from) => {
  const uncommitted = from ? "" : git(["status", "--porcelain"], checkout);
  if (uncommitted) fail(`${checkout} has uncommitted work, which the run would leave out. Commit it, or run the last commit without it by adding --from HEAD:\n${uncommitted}`);
  return git(["rev-parse", "--verify", `${from ?? "HEAD"}^{commit}`], checkout);
};

const sendCommand = (machine, repo, sha, line) => {
  const name = `exec-${sha.slice(0, 7)}-${Date.now().toString(36)}-${process.pid}`;
  const folder = `${home}/${facts.jobs}/${name}`;
  const code = { repo: `${machine.hub}/${repo}`, trees: `${machine.hub}/.worktrees/${repo}`, sha, ...facts.repos[repo] };
  const job = { name, machine: machine.name, hub: machine.hub, needs: values.needs, slots: machine.slots, env: { ...facts.env, ...machine.env }, code, leaseMs: LEASE_MS, line };
  mkdirSync(folder, { recursive: true });
  let isSent = false;
  try {
    for (const script of ["run-exec.mjs", "lease.mjs", "process-tree.mjs", "shell.mjs", "slot.mjs", "in-job.ps1", "start-outside-job.ps1"]) copyFileSync(join(scripts, script), join(folder, script));
    writeFileSync(join(folder, "job.json"), JSON.stringify(job, null, 1));
    writeFileSync(join(folder, "heard"), "");
    if (machine.ssh) {
      bundleFor(machine, repo, { [`refs/sent/${name}/tip`]: sha }, `${folder}/send.bundle`);
      ship(machine, [`${facts.jobs}/${name}`]);
    }
    isSent = true;
  } finally {
    if (machine.ssh || !isSent) rmSync(folder, { recursive: true });
  }
  const script = `${machine.jobs}/${name}/run-exec.mjs`;
  return (received) => (machine.ssh ? [sshCommand, ...sshArgs, machine.ssh, `node ${script} ${received}`] : [process.execPath, script, String(received)]);
};

const sendToAnyWorker = (send, isWanted = () => true) => {
  const { needs } = values;
  let workers = inPriority().map(machineNamed).filter((worker) => worker.ssh && !worker.session && (!needs || worker.slots[needs]) && isWanted(worker));
  if (facts.priority === "any") workers = bySpecs(workers.map((worker) => withRoom(worker)));
  for (const worker of workers) {
    const machine = worker.running ? worker : withRoom(worker);
    const slotsTaken = machine.running.filter((job) => job.needs === needs).length;
    let reason = machine.noRoom ?? (slotsTaken >= machine.slots[needs] ? `each of its ${needs} slots is taken` : undefined);
    if (!reason) {
      try {
        return { machine, commandFrom: send(machine) };
      } catch (error) {
        reason = error.message;
      }
    }
    console.error(`exec: not on ${machine.name}: ${reason}`);
  }
  return undefined;
};

const sendTo = (machine, send) => {
  if (machine.session) fail(`${machine.name} starts its jobs through a session, which cannot give back a command's exit code`);
  if (values.needs && !machine.slots[values.needs]) fail(`${machine.name} shares no ${values.needs}`);
  if (machine.ssh) refuseWithoutRoom(machine);
  return { machine, commandFrom: send(machine) };
};

const exec = async (target, words) => {
  const { repo, checkout } = checkoutOf(values.repo);
  const sha = commitToRun(checkout, values.from);
  const line = words.length === 1 ? words[0] : words.map(quote).join(" ");
  const send = (machine) => sendCommand(machine, repo, sha, line);
  const { machine, commandFrom } = (target === "any" && sendToAnyWorker(send)) || sendTo(machineNamed(target === "any" ? leadName : target), send);
  console.error(`exec: runs ${sha.slice(0, 10)} on ${machine.name}`);
  const ended = await follow({ machine: machine.name, commandFrom, leaseMs: LEASE_MS, retryMs: RECONNECT_MS });
  if (ended.failed) fail(ended.failed);
  console.error(`exec: on ${machine.name} the command ended with ${ended.code} after ${ended.minutes.toFixed(1)} min`);
  process.exitCode = exitCodeOf(ended);
};

const exitCodeOf = ({ failed, code }) => {
  if (failed) return NO_RESULT;
  return code === NO_RESULT || code !== (code & 255) ? 1 : code;
};

const sendPart = (send, partsOn) => {
  const lead = machineNamed(leadName);
  const most = Math.max(...Object.keys(facts.machines).map(partsOn));
  for (let parts = 0; parts <= most; parts += 1) {
    const sent = sendToAnyWorker(send, ({ name }) => partsOn(name) === parts);
    if (sent) return sent;
    if (partsOn(leadName) === parts && !withRoom(lead).noRoom) break;
  }
  return sendTo(lead, send);
};

const execParts = async (parts) => {
  const { repo, checkout } = checkoutOf(values.repo);
  const sha = commitToRun(checkout, values.from);
  const sentTo = [];
  const partsOn = (name) => sentTo.filter((machine) => machine === name).length;
  const ended = await Promise.all(parts.map(async ({ name, line }) => {
    const { machine, commandFrom } = sendPart((to) => sendCommand(to, repo, sha, line), partsOn);
    sentTo.push(machine.name);
    console.error(`exec: runs ${name} of ${sha.slice(0, 10)} on ${machine.name}`);
    const output = [];
    const result = await follow({ machine: machine.name, commandFrom, leaseMs: LEASE_MS, retryMs: RECONNECT_MS, show: (bytes) => output.push(bytes) });
    process.stdout.write(Buffer.concat([Buffer.from(`== ${name} on ${machine.name}\n`), ...output]));
    return { ...result, name, machine: machine.name };
  }));
  for (const { name, machine, failed, code, minutes } of ended) {
    console.error(failed ? `exec: ${name} on ${machine} gave no result: ${failed}` : `exec: ${name} on ${machine} ended with ${code} after ${minutes.toFixed(1)} min`);
  }
  const codes = ended.map(exitCodeOf);
  process.exitCode = codes.find((code) => code !== 0 && code !== NO_RESULT) ?? Math.max(...codes);
};

const partFrom = (text) => {
  const [, name, line] = /^([\w-]+)=([^]*\S[^]*)$/.exec(text) ?? fail(`write a part as <name>=<command>, not ${text}`);
  return { name, line };
};

const dash = isExec ? process.argv.indexOf("--") : -1;
const { values, positionals } = parseArgs({
  args: process.argv.slice(2, dash === -1 ? undefined : dash),
  allowPositionals: true,
  options: {
    repo: { type: "string" }, from: { type: "string" }, needs: { type: "string" },
    ...(isExec && { part: { type: "string", multiple: true } }),
    ...(!isExec && {
      brief: { type: "string" }, branch: { type: "string" }, report: { type: "string" }, model: { type: "string" },
      file: { type: "string", multiple: true }, collect: { type: "string", multiple: true }, quiet: { type: "string" }, worktree: { type: "boolean" },
      lead: { type: "string", multiple: true }, with: { type: "string", multiple: true }, without: { type: "string", multiple: true },
    }),
  },
});
const [command, target, name] = positionals;
const quiet = Number(values.quiet ?? DEFAULT_QUIET_MINUTES);
const leadName = Object.keys(facts.machines).find((key) => !facts.machines[key].ssh);
const thisMachine = Object.keys(facts.machines).find((key) => key.toLowerCase() === hostname().toLowerCase());
if (["place", "run", "exec"].includes(command) && facts.machines[thisMachine]?.ssh) fail(`${thisMachine} is a worker. Only ${leadName} hands out jobs`);
try {
  if (command === "check") check(positionals.slice(1));
  else if (isExec && values.part) {
    if (target !== "any" || dash !== -1 || name || values.needs) fail("--part goes with any, and without --needs or a command after --");
    const parts = values.part.map(partFrom);
    if (new Set(parts.map((part) => part.name)).size < parts.length) fail("two parts have the same name");
    await execParts(parts);
  }
  else if (isExec && (dash === -1 || name || !process.argv.slice(dash + 1).join("").trim())) fail("put the command after --, as in: exec <machine> -- <command> [args...]");
  else if (isExec) await exec(target ?? fail("name a machine, or any"), process.argv.slice(dash + 1));
  else if (command === "place" && target && values.lead) place(positionals.slice(1).map(jobFrom), values.lead.filter((job) => job !== "none").map(jobFrom));
  else if (command === "run" && name) {
    const machine = machineNamed(target);
    if (!machine.ssh) fail(`${machine.name} is the lead: run its jobs as subagents`);
    refuseWithoutRoom(machine);
    const start = send(machine, name, values);
    if (machine.session) {
      console.log(`Sent. Now send this to the session on ${machine.name} whose name starts with "${machine.session}", then run "wait ${machine.name} ${name}":\n`);
      console.log(`Start job ${name}. Run this as a background command, and send me one line when it ends or when you cannot run it:\n\n${start}\n\nIts brief is ${basename(name)}/brief.md in ${machine.jobs}. Do nothing else for it: the job is a new headless session, and I fetch its work myself.`);
    } else {
      const run = ssh(machine, start);
      if (run.status === 255) console.log(`lost the connection: ${run.error}`);
      wait(machine, name, quiet);
    }
  } else if (command === "wait" && name) wait(machineNamed(target), name, quiet);
  else if (command === "clean" && name) {
    const machine = machineNamed(target);
    const folder = `${home}/${facts.jobs}/${name}`;
    const { code, lead, machine: sentTo } = JSON.parse(readFileSync(`${folder}/job.json`, "utf8"));
    if (sentTo && sentTo !== machine.name) fail(`${name} was sent to ${sentTo}, not to ${machine.name}`);
    let tree = {};
    if (values.worktree && code) {
      if (!existsSync(`${folder}/out/result.json`)) fail(`${name} has not come back, so its worktree stays. Send a new job on ${code.branch}, or leave out --worktree.`);
      const { head } = JSON.parse(readFileSync(`${folder}/out/result.json`, "utf8"));
      if (head && !gitOk(["cat-file", "-e", head], `${home}/${lead.repo}`)) fail(`${lead.repo} here lacks ${head.slice(0, 10)}, the last commit of ${name}. Run "wait ${machine.name} ${name}" to bring it back first.`);
      tree = { repo: code.repo, worktree: code.worktree, branch: code.branch, head, images: imagesOf(lead.repo, code.worktree) };
    }
    const there = `${machine.jobs}/${name}`;
    const request = { action: "clean", folder: there, ...tree };
    const removedThere = ({ removed, kept } = { removed: 0, kept: [] }) => {
      rmSync(folder, { recursive: true });
      console.log(`${name}: removed from ${machine.name} and from here${removed ? `, with ${removed} images` : ""}`);
      for (const reason of kept) console.log(`IMAGES KEPT on ${machine.name}: ${reason}`);
    };
    if (sentTo && ask(machine, { action: "has", hub: machine.hub, paths: [`${facts.jobs}/${name}`] }).absent?.length) removedThere();
    else if (machine.session) {
      copyFileSync(join(scripts, "remote.mjs"), join(folder, "remote.mjs"));
      writeFileSync(join(folder, "clean.json"), JSON.stringify(request, null, 1));
      ship(machine, ["remote.mjs", "clean.json"].map((file) => `${facts.jobs}/${name}/${file}`));
      const deletes = [...(tree.worktree ? [`the worktree ${tree.worktree}`, `its branch ${tree.branch}`, ...tree.images.map((pattern) => `each Docker image named ${pattern}`)] : []), `the job folder ${there}`].join(", ");
      console.log(`Nothing is deleted yet. The account that ran the job deletes it, so send this to the session on ${machine.name} whose name starts with "${machine.session}":\n`);
      console.log(`Clean up job ${name}, which has ended. Run this, and send me what it prints:\n\nnode ${there}/remote.mjs ${there}/clean.json\n\nIt deletes ${deletes}.${tree.worktree ? ` It stops when the worktree is not at ${tree.head.slice(0, 10)}, the commit I have, or holds uncommitted work.` : ""}`);
      console.log("\nWhen the session has answered, run the same clean again to delete the job folder here.");
    } else {
      const answer = ask(machine, request);
      if (answer.error) fail(answer.error);
      removedThere(answer.images);
    }
  } else {
    console.error(USAGE);
    process.exitCode = 2;
  }
} catch (error) {
  fail(error.message);
}

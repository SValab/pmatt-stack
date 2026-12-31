import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { LANES_FOLDER, LANES_ONLY, NEEDS_THE_TREE, laneCount, openLanes, tail, lockUntilProcessEnds } from "./lanes.mjs";
import { budget } from "./heavy-gate.mjs";
import { runTied } from "./tied-run.mjs";

const DEFAULT_TIMEOUT_MINUTES = 30;
const USAGE = `usage: node try-breaks.mjs <breaks.json> [--timeout <minutes>] [--tests-share-nothing [--prepare <command>] [--lanes <count>]] -- <test command> [args...]
breaks.json: [{ "name", "file", "find", "replace", "expect", "command" (optional) }, ...]
--tests-share-nothing: many copies of the tests can run at once, because they use no fixed port, database, or folder outside the working tree. Breaks then run at the same time in lanes, which are copies of the tree.
--prepare: makes a lane ready for the tests, such as "npm install". It runs in each lane at every call, and must change nothing outside the current folder, except a package cache.
--lanes: how many lanes. The default follows the gate's cores, the free memory, and the list. When they allow fewer than 3, or a test command lacks the gate, the breaks go into the working tree one at a time.
Each command in a lane gets the lane's number, from 1, in TRY_BREAKS_LANE, and the path of the working tree in TRY_BREAKS_WORKTREE.
The lanes stay in ${LANES_FOLDER} for the next call.`;

const stop = (message, status = 1) => {
  console.error(message);
  process.exit(status);
};
const refuse = (message) => stop(message, 2);
const indent = (text) => text.replace(/^/gm, "  ");

const applyBreak = (content, { find, replace }) => {
  const encoding = content[0] === 0xff && content[1] === 0xfe ? "utf16le" : "utf8";
  const newline = content.includes(Buffer.from("\r\n", encoding)) ? "\r\n" : "\n";
  const encode = (text) => Buffer.from(text.replace(/\r?\n/g, newline), encoding);
  const target = encode(find);
  const at = content.indexOf(target);
  if (at === -1) return { error: "the text to find is not in" };
  if (content.indexOf(target, at + 1) !== -1) return { error: "the text to find occurs more than once in" };
  return { broken: Buffer.concat([content.subarray(0, at), encode(replace), content.subarray(at + target.length)]) };
};

const breakIn = (path, aBreak) => {
  if (!existsSync(path)) return { error: `there is no file ${aBreak.file}` };
  const original = readFileSync(path);
  const { broken, error } = applyBreak(original, aBreak);
  return error ? { error: `${error} ${aBreak.file}` } : { original, broken };
};

// Python runs the bytecode it kept when a source has the same size and the same time in whole seconds.
const writeAtNewSecond = (file, content) => {
  const time = new Date(Math.max(Date.now(), statSync(file).mtimeMs + 1000));
  writeFileSync(file, content);
  utimesSync(file, time, time);
};

const failureLines = (output, expect) => {
  const at = output.indexOf(expect);
  const end = output.indexOf("\n", at + expect.length);
  return output.slice(output.lastIndexOf("\n", at) + 1, end === -1 ? undefined : end).trim();
};

const judge = ({ outcome, output }, unbrokenOutput, expect) => {
  if (outcome === "timed out") return { result: "timed out", detail: tail(output) };
  if (outcome === "passed") return { result: "survived" };
  if (!output.includes(expect)) return { result: "wrong failure", detail: tail(output) };
  if (unbrokenOutput.includes(expect)) {
    return { result: "wrong failure", detail: `  the unbroken run also prints the expected text\n${tail(output)}` };
  }
  return { result: "caught", detail: indent(failureLines(output, expect)) };
};

const readCall = (argv) => {
  const dash = argv.indexOf("--");
  const command = dash === -1 ? [] : argv.slice(dash + 1);
  let call;
  try {
    call = parseArgs({
      args: argv.slice(0, dash),
      options: { timeout: { type: "string" }, "tests-share-nothing": { type: "boolean" }, prepare: { type: "string" }, lanes: { type: "string" } },
      allowPositionals: true,
    });
  } catch {}
  const { timeout = DEFAULT_TIMEOUT_MINUTES, "tests-share-nothing": useLanes = false, prepare, lanes } = call?.values ?? {};
  const timeoutMinutes = Number(timeout);
  const wantedLanes = lanes === undefined ? undefined : Number(lanes);
  const isCount = wantedLanes === undefined || (Number.isInteger(wantedLanes) && wantedLanes > 0);
  const hasFlagsForLanes = prepare !== undefined || lanes !== undefined;
  if (!command.length || call?.positionals.length !== 1 || !(timeoutMinutes > 0) || !isCount || (hasFlagsForLanes && !useLanes)) refuse(USAGE);
  return { listFile: call.positionals[0], timeoutMinutes, useLanes, wantedLanes, prepare, command };
};

const readBreaks = (listFile) => {
  const breaks = JSON.parse(readFileSync(listFile, "utf8"));
  const isComplete = (aBreak) =>
    ["name", "file", "find", "expect"].every((field) => aBreak[field] && typeof aBreak[field] === "string") &&
    typeof aBreak.replace === "string";
  if (!Array.isArray(breaks) || !breaks.length || !breaks.every(isComplete)) refuse(`${listFile} is not a complete break list\n${USAGE}`);
  return breaks;
};

const makeStateFolder = () => {
  const git = spawnSync("git", ["rev-parse", "--git-path", "try-breaks"], { encoding: "utf8" });
  if (git.status !== 0) refuse(git.stderr.trim());
  const folder = resolve(git.stdout.trim());
  mkdirSync(folder, { recursive: true });
  return folder;
};

const liveBreakIn = (folder) => {
  const liveFile = join(folder, "live.json");
  const originalFile = join(folder, "original");
  const brokenFile = join(folder, "broken");
  return {
    write: ({ name, file, original, broken }) => {
      writeFileSync(originalFile, original);
      writeFileSync(brokenFile, broken);
      writeFileSync(liveFile, JSON.stringify({ name, file: resolve(file) }));
      writeAtNewSecond(file, broken);
    },
    restore: () => {
      if (!existsSync(liveFile)) return undefined;
      const live = JSON.parse(readFileSync(liveFile, "utf8"));
      const original = readFileSync(originalFile);
      const current = readFileSync(live.file);
      if (!current.equals(original)) {
        if (!current.equals(readFileSync(brokenFile))) {
          stop(`${live.file} has changed since the break "${live.name}" went in, so it was left alone.
Take the break out by hand. The original is ${originalFile}. Then delete ${liveFile} and start again.`);
        }
        writeAtNewSecond(live.file, original);
      }
      rmSync(liveFile);
      return live;
    },
  };
};

const printResult = ({ result, name, detail }) => console.log([`${result}: ${name}`, detail].filter(Boolean).join("\n"));

const groupByCommand = (breaks) =>
  [...Map.groupBy(breaks, ({ argv }) => argv.join(" "))].map(([line, todo]) => ({ line, argv: todo[0].argv, todo, lanes: 0, unbrokenOutput: undefined }));

const tryBreak = async ({ aBreak, group, file, run, putIn, takeOut }) => {
  const { name, expect } = aBreak;
  const { original, broken, error } = breakIn(file, aBreak);
  if (error) return { name, result: "error", detail: `  ${error}`, output: group.unbrokenOutput };
  putIn({ name, file, original, broken });
  const ran = await run(group.argv);
  takeOut(original);
  return { name, output: ran.output, ...judge(ran, group.unbrokenOutput, expect) };
};

const proveInTree = async ({ breaks, folder, timeoutMinutes, lanesProblem }) => {
  const liveBreak = liveBreakIn(folder);
  const run = (argv) => runTied(argv, { logFile: join(folder, "output.log"), timeoutMinutes });
  const groups = groupByCommand(breaks);
  for (const group of groups) {
    const { outcome, output } = await run(group.argv);
    if (outcome !== "passed") {
      console.log(`the unbroken run ${outcome}, so no break was applied: ${group.line}\n${tail(output)}`);
      return undefined;
    }
    group.unbrokenOutput = output;
  }
  if (lanesProblem) {
    console.log(`lanes did not work, so the breaks run one at a time in the working tree: ${lanesProblem.message}`);
    lanesProblem.lanes?.forEach((lane) => lane.startAfreshNextTime());
  }
  const results = [];
  for (const aBreak of breaks) {
    const group = groups.find(({ todo }) => todo.includes(aBreak));
    results.push(await tryBreak({ aBreak, group, file: aBreak.file, run, putIn: liveBreak.write, takeOut: liveBreak.restore }));
    printResult(results.at(-1));
  }
  return results;
};

const proveInLanes = async ({ breaks, ...wanted }) => {
  const groups = groupByCommand(breaks);
  const results = [];
  const stopping = new AbortController();
  const stop = (problem) => stopping.abort(Object.assign(problem, { lanes }));
  const breaksPerLane = ({ todo, lanes }) => todo.length / lanes;
  const busiest = (candidates) => candidates.toSorted((a, b) => breaksPerLane(b) - breaksPerLane(a))[0];
  const groupInNeed = () => busiest(groups.filter(({ todo, lanes }) => todo.length > lanes));

  const work = async (lane) => {
    const passed = [];
    const prove = async (group) => {
      group.lanes += 1;
      const { outcome, output } = await lane.run(group.argv);
      if (outcome !== "passed") throw new Error(`the unbroken run ${outcome} in a lane: ${group.line}\n${tail(output)}`);
      group.unbrokenOutput ??= output;
      passed.push(group);
    };
    const tryNextOf = async (group) => {
      const aBreak = group.todo.shift();
      const file = join(lane.tree, aBreak.path);
      const putIn = ({ broken }) => writeAtNewSecond(file, broken);
      const takeOut = (original) => writeAtNewSecond(file, original);
      results[aBreak.index] = await tryBreak({ aBreak, group, file, run: lane.run, putIn, takeOut });
    };
    await lane.makeReady(groupInNeed);
    for (;;) {
      await lane.room();
      const mine = busiest(passed.filter(({ todo }) => todo.length));
      const other = groupInNeed();
      if (mine) await tryNextOf(mine);
      else if (other) await prove(other);
      else return;
    }
  };

  const lanes = await openLanes({ ...wanted, signal: stopping.signal });
  await Promise.all(lanes.map((lane) => work(lane).catch(stop).finally(lane.close)));
  stopping.signal.throwIfAborted();
  results.forEach(printResult);
  return results;
};

const main = async (argv) => {
  const { listFile, timeoutMinutes, useLanes, wantedLanes, prepare, command } = readCall(argv);
  const folder = makeStateFolder();
  const lock = lockUntilProcessEnds(join(folder, "lock"));
  if (!lock) stop("another run of try-breaks is active in this worktree");
  const live = liveBreakIn(folder).restore();
  if (live) console.log(`restored ${live.file}, which a killed run left with the break "${live.name}"`);

  const root = resolve(spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout.trim());
  const here = realpathSync.native(process.cwd());
  const breaks = readBreaks(listFile).map((aBreak, index) => ({
    ...aBreak,
    index,
    argv: aBreak.command ? [aBreak.command] : command,
    path: relative(root, resolve(here, aBreak.file)),
  }));

  const machineCount = () => laneCount({ breakCount: breaks.length, commands: breaks.map(({ argv }) => argv.join(" ")), cores: budget() });
  const count = useLanes ? Math.min(wantedLanes ?? machineCount(), breaks.length) : 1;
  let results;
  let lanesProblem;
  if (count > 1) {
    const files = breaks.map(({ path }) => path.replaceAll("\\", "/"));
    const inLanes = proveInLanes({ breaks, root, cwd: relative(root, here), count, files, prepare, timeoutMinutes });
    results = await inLanes.catch((problem) => void (lanesProblem = problem));
  }
  if (!results && process.env[LANES_ONLY]) stop("the breaks need the working tree", NEEDS_THE_TREE);
  results ??= await proveInTree({ breaks, folder, timeoutMinutes, lanesProblem });
  const caught = results?.filter(({ result }) => result === "caught").length;
  if (caught === 0) console.log(`no break was caught, so this run proves nothing: the tests may not have run\n${tail(results.at(-1).output)}`);
  process.exitCode = caught === breaks.length ? 0 : 1;
  lock.close();
};

await main(process.argv.slice(2));

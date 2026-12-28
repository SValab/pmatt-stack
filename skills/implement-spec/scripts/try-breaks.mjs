import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { LANES_FOLDER, laneCount, openLanes, tail, lockUntilProcessEnds } from "./lanes.mjs";
import { budget } from "./heavy-gate.mjs";
import { runTied } from "./tied-run.mjs";

const DEFAULT_TIMEOUT_MINUTES = 30;
const USAGE = `usage: node try-breaks.mjs <breaks.json> [--timeout <minutes>] [--prepare <command>] [--lanes <count>] -- <test command> [args...]
breaks.json: [{ "name", "file", "find", "replace", "expect", "command" (optional) }, ...]
--prepare: makes a copy of the working tree ready for the tests, such as "npm install". With it, the breaks run at the same time in such copies.
--lanes: how many copies. The default follows the gate's cores, the free memory, and the list. When they allow fewer than 3, the breaks go into the working tree one at a time.
The copies stay in ${LANES_FOLDER} for the next run. To free the space, delete that folder while no run is active.`;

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
    call = parseArgs({ args: argv.slice(0, dash), options: { timeout: { type: "string" }, lanes: { type: "string" }, prepare: { type: "string" } }, allowPositionals: true });
  } catch {}
  const timeoutMinutes = Number(call?.values.timeout ?? DEFAULT_TIMEOUT_MINUTES);
  const { lanes: wantedLanes, prepare } = call?.values ?? {};
  const lanes = wantedLanes === undefined ? undefined : Number(wantedLanes);
  if (!command.length || call?.positionals.length !== 1 || !(timeoutMinutes > 0) || !(lanes === undefined || (Number.isInteger(lanes) && lanes > 0))) refuse(USAGE);
  return { listFile: call.positionals[0], timeoutMinutes, lanes, prepare, command };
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
      writeFileSync(file, broken);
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
        writeFileSync(live.file, original);
      }
      rmSync(liveFile);
      return live;
    },
  };
};

const reporter = (count) => {
  const results = [];
  let printed = 0;
  return {
    add: (index, result) => {
      results[index] = result;
      for (; results[printed]; printed += 1) {
        const { result: verdict, name, detail } = results[printed];
        console.log([`${verdict}: ${name}`, detail].filter(Boolean).join("\n"));
      }
    },
    finish: (unbrokenOutput) => {
      const caught = results.filter(({ result }) => result === "caught").length;
      const lastOutput = results.findLast(({ output }) => output !== undefined)?.output ?? unbrokenOutput;
      if (!caught) console.log(`no break was caught, so this run proves nothing: the tests may not have run\n${tail(lastOutput)}`);
      process.exitCode = caught === count ? 0 : 1;
    },
  };
};

const groupByCommand = (breaks) =>
  [...Map.groupBy(breaks, ({ argv }) => argv.join(" "))].map(([line, todo]) => ({ line, argv: todo[0].argv, todo, lanes: 0, unbrokenOutput: undefined }));

const tryBreak = async ({ aBreak, group, file, run, putIn, takeOut }) => {
  const { name, expect } = aBreak;
  const { original, broken, error } = breakIn(file, aBreak);
  if (error) return { name, result: "error", detail: `  ${error}` };
  putIn({ name, file, original, broken });
  const ran = await run(group.argv);
  takeOut(original);
  return { name, output: ran.output, ...judge(ran, group.unbrokenOutput, expect) };
};

const proveInTree = async ({ groups, folder, timeoutMinutes, report, lanesProblem }) => {
  const liveBreak = liveBreakIn(folder);
  const run = (argv) => runTied(argv, { logFile: join(folder, "output.log"), timeoutMinutes });
  for (const group of groups) {
    const { outcome, output } = await run(group.argv);
    if (outcome !== "passed") {
      console.log(`the unbroken run ${outcome}, so no break was applied: ${group.line}\n${tail(output)}`);
      return false;
    }
    group.unbrokenOutput = output;
  }
  if (lanesProblem) console.log(`lanes did not work, so the breaks run one at a time in the working tree: ${lanesProblem}`);
  const inOrder = groups.flatMap((group) => group.todo.map((aBreak) => ({ group, aBreak }))).toSorted((a, b) => a.aBreak.index - b.aBreak.index);
  for (const { group, aBreak } of inOrder) {
    const result = await tryBreak({ aBreak, group, file: aBreak.file, run, putIn: liveBreak.write, takeOut: liveBreak.restore });
    report.add(aBreak.index, result);
  }
  return true;
};

const proveInLanes = async ({ lanes, groups, report, stopRuns }) => {
  const unproven = [...groups];
  const everyGroupPasses = Promise.withResolvers();
  everyGroupPasses.promise.catch(() => {});
  const problems = [];

  const work = async (lane, passed) => {
    const prove = async (group) => {
      passed.add(group);
      group.lanes += 1;
      const { outcome, output } = await lane.run(group.argv);
      if (outcome !== "passed") throw new Error(`the unbroken run ${outcome} in a lane: ${group.line}\n${tail(output)}`);
      group.unbrokenOutput ??= output;
      if (groups.every(({ unbrokenOutput }) => unbrokenOutput !== undefined)) everyGroupPasses.resolve(true);
      return true;
    };
    const tryOne = async (group, aBreak) => {
      const file = join(lane.tree, aBreak.path);
      const putIn = ({ broken }) => writeFileSync(file, broken);
      const takeOut = (original) => writeFileSync(file, original);
      try {
        report.add(aBreak.index, await tryBreak({ aBreak, group, file, run: lane.run, putIn, takeOut }));
      } catch (error) {
        group.todo.unshift(aBreak);
        throw error;
      }
      return true;
    };
    const share = (group) => group.todo.length / (group.lanes + 1);
    const busiest = (candidates) => candidates.toSorted((a, b) => share(b) - share(a))[0];
    const needsLane = () => busiest(groups.filter((group) => group.todo.length > group.lanes));

    const nextStep = () => {
      if (unproven.length) return prove(unproven.shift());
      if (passed.size && groups.some(({ unbrokenOutput }) => unbrokenOutput === undefined)) return everyGroupPasses.promise;
      const mine = busiest([...passed].filter(({ todo }) => todo.length));
      if (mine) return tryOne(mine, mine.todo.shift());
      const other = needsLane();
      return other && prove(other);
    };

    await lane.makeReady(() => unproven.length || needsLane());
    do await lane.room();
    while (await nextStep());
  };

  const leave = (error, passed) => {
    problems.push(error.message);
    for (const group of passed) group.lanes -= 1;
    if (unproven.length || groups.every((group) => group.unbrokenOutput !== undefined || group.lanes)) return;
    everyGroupPasses.reject(error);
    stopRuns();
  };
  const start = async (lane) => {
    const passed = new Set();
    await work(lane, passed).catch((error) => leave(error, passed));
    lane.close();
  };
  await Promise.all(lanes.map(start));
  if (groups.some(({ todo }) => todo.length)) return problems[0];
  for (const problem of problems) console.log(`one lane was left out: ${problem}`);
  return undefined;
};

const main = async (argv) => {
  const { listFile, timeoutMinutes, lanes, prepare, command } = readCall(argv);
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
  const groups = groupByCommand(breaks);
  const report = reporter(breaks.length);

  const machineCount = () => (prepare === undefined ? 1 : laneCount({ breakCount: breaks.length, commands: groups.map(({ line }) => line), cores: budget() }));
  const count = Math.min(lanes ?? machineCount(), breaks.length);
  let lanesProblem;
  if (count > 1) {
    const stopping = new AbortController();
    try {
      const files = breaks.map(({ path }) => path.replaceAll("\\", "/"));
      const wanted = { root, cwd: relative(root, here), count, files, prepare, timeoutMinutes };
      const opened = await openLanes({ ...wanted, signal: stopping.signal });
      lanesProblem = await proveInLanes({ lanes: opened, groups, report, stopRuns: () => stopping.abort() });
    } catch (error) {
      lanesProblem = error.message;
    }
  }
  const left = groups.filter(({ todo }) => todo.length);
  if (left.length && !(await proveInTree({ groups: left, folder, timeoutMinutes, report, lanesProblem }))) {
    process.exitCode = 1;
    return;
  }
  report.finish(groups.at(-1).unbrokenOutput);
  lock.close();
};

await main(process.argv.slice(2));

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { freemem, tmpdir } from "node:os";
import { basename, isAbsolute, join, posix } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { gatedRunsAtOnce } from "./heavy-gate.mjs";
import { runTied } from "./tied-run.mjs";

const SQLITE_BUSY = 5;
const LANES_PER_POOL = 64;
const TAIL_LINES = 20;
const MEMORY_POLL_MS = 1000;
const BREAKS_PER_LANE = 2;
const FEWEST_LANES_THAT_SAVE_TIME = 3;
const RUN_MEMORY_MB = Number(process.env.TRY_BREAKS_RUN_MEMORY_MB) || 2048;
const KEEP_UNUSED_POOL_MS = 7 * 24 * 60 * 60 * 1000;
const SPOILED = "spoiled";
const RAW_BYTES = "* -text !filter !ident !working-tree-encoding\n";
const OWN_CONFIG = "[core]\n\tautocrlf = false\n\tlongpaths = true\n\tfsmonitor = false\n";

const ofThisUser = process.getuid ? `-${process.getuid()}` : "";
export const LANES_FOLDER = join(realpathSync.native(tmpdir()), `pmatt-try-breaks${ofThisUser}`);

const envOutsideGit = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|PREFIX)$/.test(name)),
);
const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
const zeroEnded = (output) => output.split("\0").filter(Boolean);

const ANY_SEPARATORS = String.raw`[\\/]+`;

const pathMover = (from, to) => {
  const windows = process.platform === "win32";
  const [drive, ...folders] = from.split(/[\\/]/);
  const [newDrive, ...newFolders] = to.split(/[\\/]/);
  const gitBashForm = (windowsDrive) => `/${windowsDrive[0].toLowerCase()}`;
  const start = windows ? `${drive}|${gitBashForm(drive)}` : "";
  const path = folders.map((folder) => folder.replace(/[^\w]/g, "\\$&")).join(ANY_SEPARATORS);
  const mention = new RegExp(`(?<![\\w.-])(${start})(${ANY_SEPARATORS})${path}(?![\\w.-])`, windows ? "gi" : "g");
  return (text) =>
    text.replace(mention, (_, foundDrive, separator) =>
      [foundDrive.startsWith("/") ? gitBashForm(newDrive) : newDrive, ...newFolders].join(separator),
    );
};

const git = async (args, { cwd, env, input = "" }) => {
  const run = promisify(execFile)("git", ["-c", "core.hooksPath=/dev/null", ...args], { cwd, env: { ...envOutsideGit, ...env }, maxBuffer: 1 << 28, windowsHide: true });
  run.child.stdin.on("error", () => {}).end(input);
  return (await run).stdout;
};

export const lockUntilProcessEnds = (file) => {
  const lock = new DatabaseSync(file);
  try {
    lock.exec("BEGIN EXCLUSIVE");
    return lock;
  } catch (error) {
    lock.close();
    if (error.errcode !== SQLITE_BUSY) throw error;
    return undefined;
  }
};

const freeMemoryMb = () => freemem() / 2 ** 20;

export const laneCount = ({ breakCount, commands, cores, freeMemoryMb: free = freeMemoryMb(), runMemoryMb = RUN_MEMORY_MB }) => {
  const runsAtOnce = commands.map((command) => gatedRunsAtOnce(command, cores));
  if (runsAtOnce.includes(undefined)) return 1;
  const lanes = Math.min(Math.max(...runsAtOnce), Math.ceil(breakCount / BREAKS_PER_LANE), Math.floor(free / runMemoryMb));
  return lanes < FEWEST_LANES_THAT_SAVE_TIME ? 1 : lanes;
};

const deleteUnusedPools = () => {
  for (const pool of readdirSync(LANES_FOLDER).map((name) => join(LANES_FOLDER, name))) {
    try {
      if (Date.now() - statSync(pool).mtimeMs > KEEP_UNUSED_POOL_MS) rmSync(pool, { recursive: true, force: true });
    } catch {}
  }
};

const openRepo = async (dir, { format, objects }) => {
  const inGit = (...path) => join(dir, ".git", ...path);
  if (!existsSync(inGit("info", "attributes"))) {
    mkdirSync(dir, { recursive: true });
    await git(["init", "-q", "--template=", `--object-format=${format}`], { cwd: dir });
    appendFileSync(inGit("config"), OWN_CONFIG);
    for (const folder of [inGit("info"), inGit("objects", "info")]) mkdirSync(folder, { recursive: true });
    writeFileSync(inGit("info", "attributes"), RAW_BYTES);
  }
  writeFileSync(inGit("objects", "info", "alternates"), `${objects}\n`);
  rmSync(inGit("index.lock"), { force: true });
};

const takeSnapshot = async ({ root, store, repo, files }) => {
  await openRepo(store, repo);
  const listed = zeroEnded(await git(["ls-files", "-z", "-co", "--exclude-standard"], { cwd: root }));
  const named = [...listed, ...files].filter((file) => !file.endsWith("/"));
  const folders = new Set();
  for (const file of named) for (let folder = posix.dirname(file); folder !== "."; folder = posix.dirname(folder)) folders.add(folder);
  const wanted = new Set(named.filter((file) => !folders.has(file)));
  const at = { cwd: root, env: { GIT_DIR: join(store, ".git"), GIT_WORK_TREE: root } };
  const gone = zeroEnded(await git(["ls-files", "-z"], at)).filter((file) => !wanted.has(file));
  await git(["update-index", "--force-remove", "-z", "--stdin"], { ...at, input: gone.join("\0") });
  await git(["update-index", "--add", "--remove", "--replace", "-z", "--stdin"], { ...at, input: [...wanted].join("\0") });
  return (await git(["write-tree"], at)).trim();
};

const fillLane = async ({ tree, cwd, snapshot, head, repo, exclude }) => {
  await openRepo(tree, repo);
  if (existsSync(exclude)) copyFileSync(exclude, join(tree, ".git", "info", "exclude"));
  if (head) await git(["update-ref", "--no-deref", "HEAD", head], { cwd: tree });
  await git(["read-tree", "--reset", "-u", snapshot], { cwd: tree });
  await git(["clean", "-ffdq"], { cwd: tree });
  mkdirSync(join(tree, cwd), { recursive: true });
};

export const tail = (output) => output.trimEnd().split("\n").slice(-TAIL_LINES).join("\n").replace(/^/gm, "  ");

const oneAtATime = () => {
  let last = Promise.resolve();
  return (step) => {
    const ended = last.then(step);
    last = ended.catch(() => {});
    return ended;
  };
};

const prepareLane = async ({ run, prepare, snapshot, stampFile, lastStamp }) => {
  const stamp = `${snapshot} ${prepare}`;
  if (!prepare || lastStamp === stamp) return;
  rmSync(stampFile, { force: true });
  const { outcome, output } = await run([prepare]);
  if (outcome !== "passed") throw new Error(`the prepare command ${outcome}: ${prepare}\n${tail(output)}`);
  writeFileSync(stampFile, stamp);
};

const laneRunner = ({ root, tree, number, cwd, logFile, timeoutMinutes }) => {
  const intoLane = pathMover(root, tree);
  const outOfLane = pathMover(tree, root);
  const movedEnv = Object.fromEntries(Object.entries(envOutsideGit).map(([name, value]) => [name, intoLane(value)]));
  const env = { ...movedEnv, TRY_BREAKS_LANE: String(number), TRY_BREAKS_WORKTREE: root };
  return async (argv, signal) => {
    const { outcome, output } = await runTied(argv.map(intoLane), { cwd: join(tree, cwd), env, logFile, timeoutMinutes, signal });
    return { outcome, output: outOfLane(output) };
  };
};

export const openLanes = async ({ root, cwd, count, files, prepare, timeoutMinutes, signal }) => {
  const outside = files.find((file) => file.startsWith("../") || isAbsolute(file));
  if (outside) throw new Error(`${outside} is outside the worktree`);
  const [common, objects, exclude, format] = (
    await git(
      ["rev-parse", "--path-format=absolute", "--git-common-dir", "--git-path", "objects", "--git-path", "info/exclude", "--show-object-format"],
      { cwd: root },
    )
  )
    .trim()
    .split("\n");
  const head = await git(["rev-parse", "--verify", "--quiet", "HEAD"], { cwd: root }).then((sha) => sha.trim(), () => undefined);
  const pool = join(LANES_FOLDER, hash(common));
  const store = join(pool, "snapshots", hash(root));
  mkdirSync(pool, { recursive: true, mode: 0o700 });
  utimesSync(pool, new Date(), new Date());
  deleteUnusedPools();
  const takeOwnSnapshot = () => takeSnapshot({ root, store, repo: { format, objects }, files });
  const snapshot = await takeOwnSnapshot().catch(() => {
    rmSync(store, { recursive: true, force: true });
    return takeOwnSnapshot();
  });

  let running = 0;
  const firstPrepareInTurn = oneAtATime();
  const room = async () => {
    while (running > 0 && freeMemoryMb() < RUN_MEMORY_MB) await new Promise((resolve) => setTimeout(resolve, MEMORY_POLL_MS));
  };
  const lanes = [];
  for (let number = 1; lanes.length < count && number <= LANES_PER_POOL; number += 1) {
    const lock = lockUntilProcessEnds(join(pool, `${number}.lock`));
    if (!lock) continue;
    const tree = join(pool, `${basename(pool)}-${number}`);
    const runInLane = laneRunner({ root, tree, number, cwd, logFile: join(pool, `${number}.log`), timeoutMinutes });
    const stampFile = join(pool, `${number}.prepared`);
    const lastStamp = existsSync(stampFile) ? readFileSync(stampFile, "utf8") : undefined;
    const run = async (argv, stopSignal) => {
      signal.throwIfAborted();
      running += 1;
      try {
        return await runInLane(argv, stopSignal);
      } finally {
        running -= 1;
      }
    };
    lanes.push({
      tree,
      room,
      run: (argv) => run(argv, signal),
      makeReady: async (isNeeded) => {
        if (lastStamp === SPOILED) rmSync(tree, { recursive: true, force: true, maxRetries: 5 });
        await fillLane({ tree, cwd, snapshot, head, repo: { format, objects: join(store, ".git", "objects") }, exclude });
        const prepareWhenNeeded = async () => {
          if (isNeeded()) await prepareLane({ run, prepare, snapshot, stampFile, lastStamp });
        };
        return lastStamp === undefined ? firstPrepareInTurn(prepareWhenNeeded) : prepareWhenNeeded();
      },
      startAfreshNextTime: () => writeFileSync(stampFile, SPOILED),
      close: () => lock.close(),
    });
  }
  return lanes;
};

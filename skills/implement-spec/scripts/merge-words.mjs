import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CONTEXT_WORDS = 6;
const PROSE = /\.(md|mdx|markdown|txt|rst|adoc)$/i;
const NOT_THREE_VERSIONS = {
  "2,3": "both sides added this file, so there is no base to merge the words against. Merge it by hand.",
  "1,3": "ours deleted this file, and theirs changed it. Decide by hand whether it stays.",
  "1,2": "theirs deleted this file, and ours changed it. Decide by hand whether it stays.",
};

class Refusal extends Error {}

const git = (...args) => {
  const { status, stdout, stderr } = spawnSync("git", args, { maxBuffer: 1 << 28 });
  if (status !== 0 && status !== 1) throw new Refusal(stderr.toString().trim());
  return stdout;
};

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const decode = (bytes) => {
  try {
    return utf8.decode(bytes);
  } catch {
    throw new Refusal("not UTF-8 text. Merge it by hand.");
  }
};

const conflictIn = (file, takesAnyFile) => {
  if (!takesAnyFile && !PROSE.test(file)) throw new Refusal("not a prose file, and a word merge of code can join two right changes into wrong code. Merge it by hand, or pass --any-file.");
  const entries = git("--literal-pathspecs", "ls-files", "-u", "-z", "--full-name", "--", file).toString().split("\0").filter(Boolean);
  const stages = entries.map((entry) => entry.match(/^\d+ (?<blob>\w+) (?<stage>\d)\t(?<path>.+)$/s).groups);
  if (!stages.length) throw new Refusal("git lists no conflict for this path.");
  if (stages.length !== 3) throw new Refusal(NOT_THREE_VERSIONS[stages.map(({ stage }) => stage)] ?? "a rename leaves only one version of this file. Merge it by hand.");
  const [{ path }] = stages;
  return {
    versions: stages.map(({ blob }) => decode(git("cat-file", "--filters", `--path=${path}`, blob))),
    leftByGit: git("cat-file", "--filters", `AUTO_MERGE:${path}`),
  };
};

const BLANK_DIFF_LINE = new Map([["\n", ""], ["\r\n", " "]]);
const isLineEnd = (token) => BLANK_DIFF_LINE.has(token);
const tokensOf = (text) => text.split(/(\r?\n)/).flatMap((part) => (isLineEnd(part) ? [part] : part === "" ? [] : part.split(" ")));
const textOf = (tokens) =>
  tokens.map((token, i) => (i === 0 || isLineEnd(token) || isLineEnd(tokens[i - 1]) ? token : ` ${token}`)).join("");
const isSame = (a, b) => a.length === b.length && a.every((token, i) => token === b[i]);

const DIFF = ["diff", "--no-index", "--no-ext-diff", "--no-color", "--text", "-U0", "--inter-hunk-context=0", "--indent-heuristic", "--diff-algorithm=minimal"];
const changesOf = (side, base, tokens, folder) => {
  const paths = [base, tokens].map((version, i) => {
    const path = join(folder, String(i));
    writeFileSync(path, version.map((token) => `${BLANK_DIFF_LINE.get(token) ?? JSON.stringify(token)}\n`).join(""));
    return path;
  });
  const range = (start, count = "1") => (count === "0" ? [+start, +start] : [start - 1, start - 1 + +count]);
  return [...git(...DIFF, ...paths).toString().matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(([, from, count, sideFrom, sideCount]) => {
    const [start, end] = range(from, count);
    return { side, start, end, words: tokens.slice(...range(sideFrom, sideCount)) };
  });
};

const spotsOf = (changes) => {
  const spots = [];
  for (const change of changes.toSorted((a, b) => a.start - b.start || a.end - b.end)) {
    const last = spots.at(-1);
    if (last && change.start <= last.end) {
      last.changes.push(change);
      last.end = Math.max(last.end, change.end);
    } else spots.push({ start: change.start, end: change.end, changes: [change] });
  }
  return spots;
};

const changedBy = (side, base, { start, end, changes }) => {
  const words = [];
  let at = start;
  for (const change of changes.filter((change) => change.side === side)) {
    words.push(...base.slice(at, change.start), ...change.words);
    at = change.end;
  }
  return [...words, ...base.slice(at, end)];
};

const hasBothSides = (changes) => new Set(changes.map(({ side }) => side)).size === 2;

const stretchOf = (base, spot) => {
  const [ours, theirs] = ["ours", "theirs"].map((side) => changedBy(side, base, spot));
  const isClash = hasBothSides(spot.changes) && !isSame(ours, theirs);
  return { ...spot, base: base.slice(spot.start, spot.end), ours, theirs, isClash, merged: spot.changes[0]?.side === "theirs" ? theirs : ours };
};

const stretchesOf = (base, changes) => {
  const stretches = [];
  let at = 0;
  const addUnchangedLines = (end) => {
    for (let i = at; i < end; i++)
      if (isLineEnd(base[i]) || i === end - 1) {
        stretches.push(stretchOf(base, { start: at, end: i + 1, changes: [] }));
        at = i + 1;
      }
  };
  for (const spot of spotsOf(changes)) {
    addUnchangedLines(spot.start);
    stretches.push(stretchOf(base, spot));
    at = spot.end;
  }
  addUnchangedLines(base.length);
  return stretches;
};

const isAtLineStart = (stretches, version) => isLineEnd(stretches.findLast((stretch) => stretch[version].length)?.[version].at(-1) ?? "\n");
const blocksOf = (stretches) => {
  const blocks = [];
  let open = [];
  for (const stretch of stretches) {
    open.push(stretch);
    if (!["base", "ours", "theirs"].every((version) => isAtLineStart(open, version))) continue;
    blocks.push(open);
    open = [];
  }
  return open.length ? [...blocks, open] : blocks;
};

const linesOf = (block, side) => textOf(block.flatMap((stretch) => (stretch.isClash ? stretch[side] : stretch.merged))).match(/[^\n]*\n|[^\n]+$/g) ?? [];
const withMarkers = (block, lineEnd) => {
  const [ours, theirs] = [linesOf(block, "ours"), linesOf(block, "theirs")];
  let [before, after] = [0, 0];
  while (before < Math.min(ours.length, theirs.length) && ours[before] === theirs[before]) before++;
  while (after < Math.min(ours.length, theirs.length) - before && ours.at(-1 - after) === theirs.at(-1 - after)) after++;
  const between = (lines) => lines.slice(before, lines.length - after).map((line) => (line.endsWith("\n") ? line : line + lineEnd));
  return {
    before,
    text: [
      ...ours.slice(0, before),
      `<<<<<<< ours${lineEnd}`,
      ...between(ours),
      `=======${lineEnd}`,
      ...between(theirs),
      `>>>>>>> theirs${lineEnd}`,
      ...ours.slice(ours.length - after),
    ].join(""),
  };
};

const shown = (tokens) => textOf(tokens).replaceAll(/\r?\n/g, "⏎");
const context = (tokens, isAfterChange, isBeforeChange) => {
  const [head, tail] = [isAfterChange ? CONTEXT_WORDS : 0, isBeforeChange ? CONTEXT_WORDS : 0];
  const words = isBeforeChange || !isLineEnd(tokens.at(-1)) ? tokens : tokens.slice(0, -1);
  if (words.length <= head + tail) return [shown(words)];
  return [shown(words.slice(0, head)), "…", shown(words.slice(words.length - tail))];
};
const excerpt = (base, block, side) => {
  const changes = block.flatMap((stretch) => stretch.changes.filter((change) => change.side === side).map((change) => ({ ...change, isClash: stretch.isClash })));
  const parts = [];
  let at = block[0].start;
  for (const [i, change] of changes.entries()) {
    const [gone, added] = [base.slice(change.start, change.end), change.words].map(shown);
    parts.push(...context(base.slice(at, change.start), i > 0, true));
    parts.push(`${change.isClash ? "!" : ""}${gone && `[-${gone}-]`}${added && `{+${added}+}`}`);
    at = change.end;
  }
  return [...parts, ...context(base.slice(at, block.at(-1).end), true, false)].filter(Boolean).join(" ");
};

const places = (count) => `${count} place${count === 1 ? "" : "s"}`;
const merge = (file, base, ours, theirs, folder) => {
  const lineEnd = ours.find(isLineEnd) ?? "\n";
  const changes = [...changesOf("ours", base, ours, folder), ...changesOf("theirs", base, theirs, folder)];
  const reviews = [];
  let [text, line, clashes] = ["", 1, 0];
  for (const block of blocksOf(stretchesOf(base, changes))) {
    const isClash = block.some((stretch) => stretch.isClash);
    const merged = isClash ? withMarkers(block, lineEnd) : { before: 0, text: textOf(block.flatMap((stretch) => stretch.merged)) };
    if (hasBothSides(block.flatMap((stretch) => stretch.changes)))
      reviews.push(
        [
          `${file}:${line + merged.before}`,
          `  ours:   ${excerpt(base, block, "ours")}`,
          `  theirs: ${excerpt(base, block, "theirs")}`,
          `  result: ${isClash ? "in conflict at !, between the markers" : shown(tokensOf(merged.text.trimEnd()))}`,
        ].join("\n"),
      );
    if (isClash) clashes++;
    text += merged.text;
    line += merged.text.split("\n").length - 1;
  }
  const verdict = clashes ? `words conflict in ${places(clashes)}. The file holds both versions between markers.` : "no words conflict.";
  const heading = reviews.length ? `Both sides changed ${places(reviews.length)}:` : "No line has changes from both sides.";
  return { text, clashes, review: [`${file}: ${verdict} ${heading}`, ...reviews].join("\n\n") };
};

const mergeInPlace = (file, takesAnyFile, folder) => {
  try {
    const { versions, leftByGit } = conflictIn(file, takesAnyFile);
    const merged = merge(file, ...versions.map(tokensOf), folder);
    const present = readFileSync(file);
    if (!present.equals(leftByGit) && !present.equals(Buffer.from(merged.text)))
      throw new Refusal(`edited since the merge stopped, so nothing was written. To drop the edits and start again, run "git restore --source=AUTO_MERGE --worktree -- ${file}" first.`);
    writeFileSync(file, merged.text);
    return { report: merged.review, isDone: !merged.clashes };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { report: `${file}: ${error.message}`, isDone: false };
  }
};

const args = process.argv.slice(2);
const files = args.filter((arg) => arg !== "--any-file");
if (!files.length) {
  console.error(
    "Usage: node merge-words.mjs [--any-file] <file>...\n" +
      "Run it while a merge is stopped on a conflict. It merges each prose file word by word into the working tree, stages nothing,\n" +
      "and prints each line that both sides changed. Exits 1 while words conflict or a file could not be merged.",
  );
  process.exit(2);
}
const folder = mkdtempSync(join(tmpdir(), "merge-words-"));
try {
  for (const file of files) {
    const { report, isDone } = mergeInPlace(file, args.includes("--any-file"), folder);
    console.log(`${report}\n`);
    if (!isDone) process.exitCode = 1;
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}

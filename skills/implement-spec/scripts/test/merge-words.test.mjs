import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../merge-words.mjs", import.meta.url));

const root = mkdtempSync(join(tmpdir(), "merge-words-"));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
const emptyConfig = join(root, "gitconfig");
writeFileSync(emptyConfig, "");
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: emptyConfig,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
};
const git = (cwd, ...args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
};
const run = (cwd, ...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env });
  return { status, out: stdout, err: stderr };
};
const read = (repo, file) => readFileSync(join(repo, file), "utf8");

const stoppedMerge = (files, config = []) => {
  const repo = mkdtempSync(join(root, "repo-"));
  git(repo, "init", "-q", "-b", "ours");
  for (const [key, value] of config) git(repo, "config", key, value);
  const commit = (side) => {
    for (const [file, texts] of Object.entries(files)) {
      if (texts[side] === null) rmSync(join(repo, file), { force: true });
      else writeFileSync(join(repo, file), texts[side]);
    }
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "--allow-empty", "-m", side);
  };
  commit("base");
  git(repo, "checkout", "-q", "-b", "theirs");
  commit("theirs");
  git(repo, "checkout", "-q", "ours");
  commit("ours");
  const merge = spawnSync("git", ["merge", "--no-ff", "--no-edit", "theirs"], { cwd: repo, encoding: "utf8", env });
  assert.equal(merge.status, 1, `the merge did not stop: ${merge.stdout}${merge.stderr}`);
  return repo;
};

test("a line where each side changed other words takes both changes, and stays unstaged", () => {
  const repo = stoppedMerge({
    "a.md": {
      base: "# Plans\n\nA buyer sends a plan to one approver, who has five days to answer it in writing.\n",
      ours: "# Plans\n\nA buyer sends a plan to two approvers, who has five days to answer it in writing.\n",
      theirs: "# Plans\n\nA buyer sends a plan to one approver, who has five days to answer it by email.\n",
    },
  });
  const { status } = run(repo, "a.md");
  assert.equal(read(repo, "a.md"), "# Plans\n\nA buyer sends a plan to two approvers, who has five days to answer it by email.\n");
  assert.equal(status, 0);
  assert.equal(git(repo, "status", "--porcelain"), "UU a.md\n");
});

test("words that clash leave conflict markers around only their own lines, and exit 1", () => {
  const cases = {
    "same-word.md": {
      base: "Before.\nA plan has three lots, and each lot has one buyer.\nAfter.\n",
      ours: "Before.\nA plan has four lots, and each lot has one buyer.\nAfter.\n",
      theirs: "Before.\nA plan has five lots, and each lot has two buyers.\nAfter.\n",
      merged:
        "Before.\n<<<<<<< ours\nA plan has four lots, and each lot has two buyers.\n=======\n" +
        "A plan has five lots, and each lot has two buyers.\n>>>>>>> theirs\nAfter.\n",
    },
    "both-add-a-row.md": {
      base: "| a | first |\n| z | last |\n",
      ours: "| a | first |\n| b | from ours |\n| z | last |\n",
      theirs: "| a | first |\n| c | from theirs |\n| z | last |\n",
      merged: "| a | first |\n<<<<<<< ours\n| b | from ours |\n=======\n| c | from theirs |\n>>>>>>> theirs\n| z | last |\n",
    },
    "both-add-rows-and-some-are-the-same.md": {
      base: "| a | first |\n",
      ours: "| a | first |\n| s | shared |\n| b | from ours |\n| t | shared too |\n",
      theirs: "| a | first |\n| s | shared |\n| c | from theirs |\n| t | shared too |\n",
      merged: "| a | first |\n| s | shared |\n<<<<<<< ours\n| b | from ours |\n=======\n| c | from theirs |\n>>>>>>> theirs\n| t | shared too |\n",
    },
    "deleted-and-edited.md": {
      base: "Before.\n\nA plan has three lots.\n\nAfter.\n",
      ours: "Before.\n\nAfter.\n",
      theirs: "Before.\n\nA plan has five lots.\n\nAfter.\n",
      merged: "Before.\n\n<<<<<<< ours\n=======\nA plan has five lots.\n\n>>>>>>> theirs\nAfter.\n",
    },
    "no-last-line-end.md": {
      base: "Before.\nthree lots",
      ours: "Before.\nfour lots",
      theirs: "Before.\nfive lots",
      merged: "Before.\n<<<<<<< ours\nfour lots\n=======\nfive lots\n>>>>>>> theirs\n",
    },
  };
  const files = Object.keys(cases);
  const repo = stoppedMerge(cases);
  assert.equal(run(repo, ...files).status, 1);
  for (const file of files) assert.equal(read(repo, file), cases[file].merged, file);
});

const plan = (lots, buyers) => `Before.\nA plan has ${lots} lots, and each lot has ${buyers} buyer.\nAfter.\n`;
const crlf = (text) => text.replaceAll("\n", "\r\n");
for (const { name, config, files } of [
  {
    name: "as the repo stores them",
    files: {
      "crlf.md": { base: crlf(plan("three", "one")), ours: crlf(plan("four", "one")), theirs: crlf(plan("three", "no")), merged: crlf(plan("four", "no")) },
      "crlf-clash.md": {
        base: crlf(plan("three", "one")),
        ours: crlf(plan("four", "one")),
        theirs: crlf(plan("five", "one")),
        merged: crlf(`Before.\n<<<<<<< ours\n${plan("four", "one").split("\n")[1]}\n=======\n${plan("five", "one").split("\n")[1]}\n>>>>>>> theirs\nAfter.\n`),
      },
      "ours-turns-lf-into-crlf.md": { base: plan("three", "one"), ours: crlf(plan("three", "one")), theirs: plan("three", "no"), merged: crlf(plan("three", "no")) },
      "spaces.md": {
        base: "\n\n  - a  plan\tof \u201cthree\u201d lots   for one buyer  \n\n",
        ours: "\n\n  - a  plan\tof \u201cfour\u201d lots   for one buyer  \n\n",
        theirs: "\n\n  - a  plan\tof \u201cthree\u201d lots   for no buyer  \n\n",
        merged: "\n\n  - a  plan\tof \u201cfour\u201d lots   for no buyer  \n\n",
      },
      "no-last-line-end.md": { base: "three lots for one buyer", ours: "four lots for one buyer", theirs: "three lots for no buyer", merged: "four lots for no buyer" },
    },
  },
  {
    name: "as a checkout with core.autocrlf turns them",
    config: [["core.autocrlf", "true"]],
    files: { "a.md": { base: plan("three", "one"), ours: plan("four", "one"), theirs: plan("three", "no"), merged: crlf(plan("four", "no")) } },
  },
])
  test(`the merged file keeps line ends, spaces, tabs, and the last line end, ${name}`, () => {
    const repo = stoppedMerge(files, config);
    run(repo, ...Object.keys(files));
    for (const [file, { merged }] of Object.entries(files)) assert.equal(read(repo, file), merged, file);
  });

test("a file it cannot merge is left as it is with the reason, exits 1, and does not stop the other files", () => {
  const edited = { base: plan("three", "one"), ours: plan("four", "one"), theirs: plan("three", "no") };
  const latin1 = (text) => Buffer.from(text, "latin1");
  const refused = {
    "both-added.md": [{ ...edited, base: null }, "both sides added this file, so there is no base to merge the words against. Merge it by hand."],
    "ours-deleted.md": [{ ...edited, ours: null }, "ours deleted this file, and theirs changed it. Decide by hand whether it stays."],
    "theirs-deleted.md": [{ ...edited, theirs: null }, "theirs deleted this file, and ours changed it. Decide by hand whether it stays."],
    "one-side.md": [{ ...edited, theirs: edited.base }, "git lists no conflict for this path."],
    "code.ts": [edited, "not a prose file, and a word merge of code can join two right changes into wrong code. Merge it by hand, or pass --any-file."],
    "latin1.md": [{ base: latin1("caf\u00e9 one two three"), ours: latin1("caf\u00e9 1 two three"), theirs: latin1("caf\u00e9 one two 3") }, "not UTF-8 text. Merge it by hand."],
  };
  const repo = stoppedMerge({ ...Object.fromEntries(Object.entries(refused).map(([file, [texts]]) => [file, texts])), "good.md": edited });
  const bytes = () => Object.keys(refused).map((file) => readFileSync(join(repo, file), "latin1"));
  const before = bytes();
  const { status, out } = run(repo, ...Object.keys(refused), "missing.md", "good.md");
  assert.deepEqual(bytes(), before);
  assert.deepEqual(out.split("\n\n").slice(0, 8), [
    ...Object.entries(refused).map(([file, [, reason]]) => `${file}: ${reason}`),
    "missing.md: git lists no conflict for this path.",
    "good.md: no words conflict. Both sides changed 1 place:",
  ]);
  assert.equal(status, 1);
  assert.equal(read(repo, "good.md"), plan("four", "no"));

  assert.equal(run(repo, "--any-file", "code.ts").status, 0);
  assert.equal(read(repo, "code.ts"), plan("four", "no"));
});

test("a second run repeats the review, and never writes over an edit made by hand", () => {
  const repo = stoppedMerge({ "a.md": { base: plan("three", "one"), ours: plan("four", "one"), theirs: plan("five", "one") } });
  const first = run(repo, "a.md");
  assert.deepEqual(run(repo, "a.md"), first);

  writeFileSync(join(repo, "a.md"), plan("nine", "one"));
  assert.deepEqual(run(repo, "a.md"), {
    status: 1,
    out: 'a.md: edited since the merge stopped, so nothing was written. To drop the edits and start again, run "git restore --source=AUTO_MERGE --worktree -- a.md" first.\n\n',
    err: "",
  });
  assert.equal(read(repo, "a.md"), plan("nine", "one"));

  git(repo, "restore", "--source=AUTO_MERGE", "--worktree", "--", "a.md");
  assert.deepEqual(run(repo, "a.md"), first);
});

test("the review shows each line that both sides changed, with each side's words and the result", () => {
  const repo = stoppedMerge({
    "clean.md": {
      base:
        "The page shows only one date.\n\n" +
        "An endpoint takes a person with the right it names, and the kernel checks that right before the handler runs, for any active person.\n\n" +
        "There are three rules here, in this order.\n",
      ours:
        "The page shows only one date, in bold.\n\n" +
        "An endpoint takes a person with the right it names, and the kernel checks that right before the handler runs, for any active person or service.\n\n" +
        "There are four rules here, in this order.\n",
      theirs:
        "The page shows only one date.\n\n" +
        "An endpoint takes a person with a right it names, and the kernel checks that right before the handler runs, for any active person.\n\n" +
        "There are four rules here, in this order.\n",
    },
    "clash.md": {
      base: "First.\n\nA plan has three lots, and each lot has one buyer.\n\nThe last line has three words.\n",
      ours: "First.\n\nA plan has four lots, and each lot has one buyer.\n\nThe final line has three words.\n",
      theirs: "First.\n\nA plan has five lots, and each lot has two buyers.\n\nThe last line has six words.\n",
    },
    "apart.md": {
      base: "One.\n| a | first |\n| z | last of two |\n",
      ours: "One again.\n| a | first |\n| b | new |\n| z | last of two |\n",
      theirs: "One.\n| a | first |\n| z | last of three |\n",
    },
  });
  const { out } = run(repo, "clean.md", "clash.md", "apart.md");
  assert.equal(
    out,
    `clean.md: no words conflict. Both sides changed 2 places:

clean.md:3
  ours:   … the handler runs, for any active [-person.-]{+person or service.+}
  theirs: An endpoint takes a person with [-the-]{+a+} right it names, and the kernel …
  result: An endpoint takes a person with a right it names, and the kernel checks that right before the handler runs, for any active person or service.

clean.md:5
  ours:   There are [-three-]{+four+} rules here, in this order.
  theirs: There are [-three-]{+four+} rules here, in this order.
  result: There are four rules here, in this order.

clash.md: words conflict in 1 place. The file holds both versions between markers. Both sides changed 2 places:

clash.md:3
  ours:   A plan has ![-three-]{+four+} lots, and each lot has one …
  theirs: A plan has ![-three-]{+five+} lots, and each lot has [-one buyer.-]{+two buyers.+}
  result: in conflict at !, between the markers

clash.md:9
  ours:   The [-last-]{+final+} line has three words.
  theirs: The last line has [-three-]{+six+} words.
  result: The final line has six words.

apart.md: no words conflict. No line has changes from both sides.

`,
  );
});

# Examples for `node --test`

These come from a TypeScript repo that runs `node --test` on Windows. Adapt the names and paths.

## Give each test process its own temp root

Save this preload as `test/fixtures/temp-root.ts`, and load it before the tests: `node --import ./test/fixtures/temp-root.ts --test "test/**/*.test.ts"`.

```ts
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const parent = join(tmpdir(), '<project>-tests');

const remove = (path: string) => {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3 });
  } catch {}
};

const removeEach = (dir: string) => {
  for (const entry of readdirSync(dir)) remove(join(dir, entry));
  remove(dir);
};

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err instanceof Error && 'code' in err && err.code === 'EPERM';
  }
};

mkdirSync(parent, { recursive: true });
for (const name of readdirSync(parent)) {
  const pid = Number(/^process-(\d+)-/.exec(name)?.[1]);
  if (!isRunning(pid)) removeEach(join(parent, name));
}

const root = mkdtempSync(join(parent, `process-${process.pid}-`));
process.env.TEMP = process.env.TMP = process.env.TMPDIR = root;
process.on('exit', () => removeEach(root));
```

When a launcher process also loads this preload, pin the parent folder so the child processes reuse it rather than nest their roots inside the launcher's root:

```ts
const parent = process.env.PROJECT_TESTS_TEMP ??= join(tmpdir(), '<project>-tests');
```

## Start the slowest files first

Save this launcher as `test/run-suite.ts`, and set the `test` script to `node --import ./test/fixtures/temp-root.ts test/run-suite.ts`. To run a subset, pass file arguments: `pnpm test test/foo.test.ts`. The launcher records each file's time in a gitignored file, and the next run starts the slowest file first. A file with no record is ranked by its line count, so a new big file starts early.

```ts
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

const durationsFile = '.state/test-durations.json';
const seconds: Record<string, number> = existsSync(durationsFile) ? JSON.parse(readFileSync(durationsFile, 'utf8')) : {};
const guess = (file: string) => readFileSync(file, 'utf8').split('\n').length;

const named = process.argv.slice(2);
const files = (named.length ? named : globSync('test/**/*.test.ts')).map((file) => file.replaceAll('\\', '/'));
const slowestFirst = files.map((file) => ({ file, weight: seconds[file] ?? guess(file) })).sort((a, b) => b.weight - a.weight).map(({ file }) => file);

const suite = run({ files: slowestFirst, concurrency: Number(process.env.TEST_CONCURRENCY ?? 6), execArgv: ['--import', './test/fixtures/temp-root.ts'] });
const measured: Record<string, number> = {};
const recordFile = ({ nesting, file, details }: { nesting: number; file?: string; details: { duration_ms: number } }) => {
  if (nesting !== 0 || !file) return;
  const key = file.replaceAll('\\', '/').replace(/^.*?\/test\//, 'test/');
  measured[key] = (measured[key] ?? 0) + details.duration_ms / 1000;
  seconds[key] = Math.round(measured[key]);
};
suite.on('test:pass', recordFile);
suite.on('test:fail', (data) => {
  process.exitCode = 1;
  recordFile(data);
});
suite.on('end', () => {
  mkdirSync(dirname(durationsFile), { recursive: true });
  writeFileSync(durationsFile, `${JSON.stringify(seconds, null, 2)}\n`);
});
suite.compose(spec).pipe(process.stdout);
```

Set `concurrency` to the value that the step "Tune the workers last" in [SKILL.md](../SKILL.md) picked.

## Build a git fixture once and copy it

A fixture passes `fromTemplate` its build function and a key. Each variant of the setup has its own key.

```ts
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const templates = new Map<string, string>();

const pathForms = (path: string): [escaped: string, slashed: string] => [path.replaceAll('\\', '\\\\'), path.replaceAll('\\', '/')];

function repoint({ copy, template }: { copy: string; template: string }) {
  const configs = readdirSync(copy, { recursive: true, encoding: 'utf8' }).filter((file) => basename(file) === 'config' && dirname(file).endsWith('.git'));
  const [templateEscaped, templateSlashed] = pathForms(template);
  const [copyEscaped, copySlashed] = pathForms(copy);
  for (const file of configs) {
    const path = join(copy, file);
    const text = readFileSync(path, 'utf8');
    const moved = text.replaceAll(templateEscaped, copyEscaped).replaceAll(templateSlashed, copySlashed);
    if (moved !== text) writeFileSync(path, moved);
  }
}

export function fromTemplate({ key, root, build }: { key: string; root: string; build: (root: string) => void }) {
  let template = templates.get(key);
  if (!template) {
    template = mkdtempSync(join(tmpdir(), 'repo-template-'));
    build(template);
    templates.set(key, template);
  }
  cpSync(template, root, { recursive: true });
  repoint({ copy: root, template });
}
```

A fixture calls `fromTemplate` like this:

```ts
const root = mkdtempSync(join(tmpdir(), 'implement-'));
fromTemplate({ key: `implement ${seedBranches.join(' ')}`, root, build: (template) => implementRepos({ root: template, seedBranches }) });
```

## Trace the processes one test starts

Copy [spawn-trace.mjs](../scripts/spawn-trace.mjs) into the repo's `.scratch/` folder, because `--import` takes a relative path or a `file://` URL, not a bare Windows path. Run one test with the trace: `SPAWN_TRACE=$PWD/trace.tsv node --import ./.scratch/spawn-trace.mjs --test --test-name-pattern="<test name>" <file>`. Then sum `trace.tsv` by program and subcommand. The sum takes the first argument as the subcommand, so `git -C <dir> clone` counts as `git -C`:

```sh
awk -F'\t' '{split($4,a," "); k=a[1]" "a[2]; n[k]++; t[k]+=$3} END {for (k in n) printf "%6d ms %4d x  %s\n", t[k], n[k], k}' trace.tsv | sort -nr | head
```

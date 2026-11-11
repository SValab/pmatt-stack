import { appendFileSync, readFileSync } from "node:fs";

const stdin = readFileSync(0, "utf8");
appendFileSync(process.env.FAKE_CLAUDE_MARKER, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), stdin }) + "\n");
if (process.env.FAKE_CLAUDE_HANG === "1") setInterval(() => {}, 60_000);
if (process.env.FAKE_CLAUDE_FAIL) {
  process.stderr.write(process.env.FAKE_CLAUDE_FAIL);
  process.exitCode = 1;
}

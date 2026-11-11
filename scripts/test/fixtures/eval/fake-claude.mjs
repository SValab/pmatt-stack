import { appendFileSync } from "node:fs";

appendFileSync(process.env.FAKE_CLAUDE_MARKER, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }) + "\n");
if (process.env.FAKE_CLAUDE_HANG === "1") setInterval(() => {}, 60_000);

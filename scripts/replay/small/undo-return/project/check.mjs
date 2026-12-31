import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const files = readdirSync(".", { recursive: true }).map((path) => path.replaceAll("\\", "/")).filter((path) => /^(?:src|test)\/.*\.mjs$/.test(path));
for (const file of files) execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
const unnamed = files.filter((path) => path.startsWith("test/") && !path.endsWith("shed.mjs") && !readFileSync("docs/behaviours.md", "utf8").includes(path));
if (unnamed.length) {
  console.error(`docs/behaviours.md does not name ${unnamed.join(", ")}`);
  process.exitCode = 1;
}

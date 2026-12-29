// Usage: node wait-memory.mjs <GB> [<minutes>]
// Exits 0 once this machine has that much free memory, and 1 when it stays short for the minutes, 20 by default.
import { freemem } from "node:os";

const [needed, minutes] = [Number(process.argv[2]), Number(process.argv[3] ?? 20)];
if (!(needed > 0) || !(minutes >= 0)) {
  console.error("Usage: node wait-memory.mjs <GB> [<minutes>]");
  process.exit(2);
}
const freeGB = () => freemem() / 1024 ** 3;
const until = Date.now() + minutes * 60_000;
while (freeGB() < needed) {
  if (Date.now() >= until) {
    console.log(`${freeGB().toFixed(1)} GB free after ${minutes} min, and ${needed} GB is needed`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, Math.min(5000, until - Date.now())));
}
console.log(`${freeGB().toFixed(1)} GB free, and ${needed} GB is needed`);

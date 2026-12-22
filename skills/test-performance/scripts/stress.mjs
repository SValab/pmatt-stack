// Runs a command as several copies at once, for a number of rounds, and says which copies failed.
// Usage: node stress.mjs [--copies 8] [--rounds 2] [--logs <folder>] -- <command>
// Exit code 1 when any copy fails. Each copy's output goes to <folder>/<round>-<copy>.log.
import { spawn } from "node:child_process"
import { createWriteStream, mkdirSync } from "node:fs"
import { join } from "node:path"

const args = process.argv.slice(2)
const split = args.indexOf("--")
const command = split < 0 ? "" : args.slice(split + 1).join(" ")
const options = split < 0 ? args : args.slice(0, split)
const option = (name, fallback) => {
  const at = options.indexOf(`--${name}`)
  return at < 0 ? fallback : options[at + 1]
}
const copies = Number(option("copies", 8))
const rounds = Number(option("rounds", 2))
const logs = option("logs", join(".scratch", "stress"))
if (command === "" || !(copies > 0) || !(rounds > 0)) {
  console.error("Usage: node stress.mjs [--copies 8] [--rounds 2] [--logs <folder>] -- <command>")
  process.exit(2)
}
mkdirSync(logs, { recursive: true })

const runCopy = (round, copy) =>
  new Promise((resolve) => {
    const log = join(logs, `${round}-${copy}.log`)
    const started = performance.now()
    const child = spawn(command, { shell: true, stdio: ["ignore", "pipe", "pipe"] })
    const file = createWriteStream(log)
    child.stdout.pipe(file, { end: false })
    child.stderr.pipe(file, { end: false })
    child.on("close", (code) => {
      file.end()
      resolve({ code, log, seconds: (performance.now() - started) / 1000 })
    })
  })

const failed = []
for (let round = 1; round <= rounds; round++) {
  const results = await Promise.all(Array.from({ length: copies }, (_, index) => runCopy(round, index + 1)))
  const bad = results.filter(({ code }) => code !== 0)
  failed.push(...bad)
  const slowest = Math.max(...results.map(({ seconds }) => seconds)).toFixed(1)
  console.log(`round ${round}: ${copies - bad.length} of ${copies} passed, slowest copy ${slowest} s`)
}
for (const { code, log } of failed) console.log(`failed (exit ${code}): ${log}`)
process.exit(failed.length > 0 ? 1 : 0)

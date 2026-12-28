import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const POLL_MS = 3000;
const WAIT_STALE_MS = 60_000;
const { name, slots } = JSON.parse(readFileSync(join(import.meta.dirname, "job.json"), "utf8"));
const slotsFolder = join(dirname(import.meta.dirname), ".slots");
mkdirSync(slotsFolder, { recursive: true });
const [command, resource, option] = process.argv.slice(2);

const ownerOf = (slot) => {
  try {
    return JSON.parse(readFileSync(join(slotsFolder, slot, "owner.json"), "utf8"));
  } catch {
    return undefined;
  }
};
const died = (job) => {
  if (!existsSync(join(dirname(import.meta.dirname), job))) return true;
  try {
    process.kill(JSON.parse(readFileSync(join(dirname(import.meta.dirname), job, "started.json"), "utf8")).pid, 0);
    return false;
  } catch (error) {
    return error.code === "ESRCH";
  }
};
const numbers = Array.from({ length: slots[resource] ?? 0 }, (_, index) => index + 1);
const mine = () => numbers.filter((number) => ownerOf(`${resource}-${number}`)?.job === name);
const queue = () =>
  readdirSync(slotsFolder).filter((file) => {
    try {
      return file.startsWith(`wait-${resource}-`) && Date.now() - statSync(join(slotsFolder, file)).mtimeMs < WAIT_STALE_MS;
    } catch {
      return false;
    }
  }).sort();
const take = () => {
  for (const number of numbers) {
    try {
      mkdirSync(join(slotsFolder, `${resource}-${number}`));
    } catch (error) {
      // Windows answers EPERM instead of EEXIST while it is still deleting the folder.
      if (error.code !== "EEXIST" && error.code !== "EPERM") throw error;
      const holder = ownerOf(`${resource}-${number}`)?.job;
      if (!holder || !died(holder)) continue;
      console.error(`${holder} died with ${resource} ${number}. Remove what it left there first.`);
    }
    writeFileSync(join(slotsFolder, `${resource}-${number}`, "owner.json"), JSON.stringify({ job: name, since: new Date().toISOString() }));
    return number;
  }
  return undefined;
};

if (command === "status") {
  for (const [shared, count] of Object.entries(slots)) {
    for (let number = 1; number <= count; number += 1) {
      const taken = existsSync(join(slotsFolder, `${shared}-${number}`));
      const holder = ownerOf(`${shared}-${number}`);
      console.log(`${shared} ${number}: ${taken ? (holder ? `${holder.job}${died(holder.job) ? ", which died" : ` since ${holder.since}`}` : "taken") : "free"}`);
    }
  }
  for (const file of readdirSync(slotsFolder).filter((name) => name.startsWith("wait-")).sort()) console.log(`waiting: ${file.replace(/^wait-(.+?)-\d{15}-/, "$1, ")}`);
} else if (!numbers.length || !["acquire", "release"].includes(command)) {
  console.error(`usage: node slot.mjs acquire <resource> [--spare] | release <resource> [number] | status. acquire waits for its turn, then prints only the slot's number. With --spare, a job that holds a slot gets one more when it is free and no job waits, and never waits itself. release gives back every slot that the job holds, or the one that you name. This machine shares: ${Object.keys(slots).join(", ") || "nothing"}`);
  process.exitCode = 2;
} else if (command === "acquire" && option === "--spare") {
  const number = mine().length > 0 && queue().length === 0 ? take() : undefined;
  if (number === undefined) {
    console.error(`no spare ${resource}: ${mine().length > 0 ? "go on with the slot you hold" : `acquire ${resource} first`}`);
    process.exitCode = 1;
  } else console.log(number);
} else if (command === "acquire") {
  let [number] = mine();
  if (number === undefined) {
    const ticket = join(slotsFolder, `wait-${resource}-${String(Date.now()).padStart(15, "0")}-${name}`);
    writeFileSync(ticket, "");
    try {
      while (!ticket.endsWith(queue()[0] ?? "") || (number = take()) === undefined) {
        await sleep(POLL_MS);
        if (!existsSync(ticket)) writeFileSync(ticket, "");
        utimesSync(ticket, new Date(), new Date());
      }
    } finally {
      rmSync(ticket, { force: true });
    }
  }
  console.log(number);
} else {
  const held = mine().filter((number) => option === undefined || number === Number(option));
  if (held.length === 0) {
    console.error(`${name} holds no ${resource}${option === undefined ? "" : ` ${option}`}`);
    process.exitCode = 1;
  }
  for (const number of held) {
    rmSync(join(slotsFolder, `${resource}-${number}`), { recursive: true });
    console.log(`released ${resource} ${number}`);
  }
}

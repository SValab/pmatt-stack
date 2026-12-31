import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const usage = "usage: node schedule-replay.mjs <schedule.json>";

export const readEdges = (text) =>
  new Map(
    text
      .split("\n")
      .map((line) => line.match(/^\s*(\w+):(.*)/))
      .filter(Boolean)
      .map(([, ticket, blockers]) => [ticket, blockers.match(/\w+/g) ?? []]),
  );

const upperMedian = (numbers) => numbers.toSorted((a, b) => a - b)[numbers.length >> 1];

export const minutesOf = ({ tickets, times, overheadMinutes = 0 }, { build = 0, fix = 0, floorMinutes = 0 } = {}) => {
  const usualMinutes = (step) => {
    const known = Object.values(times).map((time) => time[step]).filter((minutes) => minutes !== undefined);
    if (!known.length) throw new Error(`times holds no ${step} time, so there is no median for the other tickets`);
    return upperMedian(known);
  };
  const changed = (minutes, change) => (change ? Math.max(Math.min(floorMinutes, minutes), minutes + change) : minutes);
  const minutesOfTicket = (ticket) => {
    const time = times[ticket] ?? {};
    const hadNoFix = time.build !== undefined && time.fix === undefined;
    return changed(time.build ?? usualMinutes("build"), build) + (hadNoFix ? 0 : changed(time.fix ?? usualMinutes("fix"), fix)) + overheadMinutes;
  };
  return new Map(tickets.map((ticket) => [ticket, minutesOfTicket(ticket)]));
};

const longestChainFrom = (edges, minutes) => {
  const dependants = new Map([...edges.keys()].map((ticket) => [ticket, []]));
  for (const [ticket, blockers] of edges)
    for (const blocker of blockers) {
      if (!dependants.has(blocker)) throw new Error(`ticket ${ticket} waits for ${blocker}, which has no line in the edges file`);
      dependants.get(blocker).push(ticket);
    }
  const lengths = new Map();
  const lengthFrom = (ticket) => {
    if (lengths.get(ticket) === "open") throw new Error(`ticket ${ticket} waits for itself`);
    if (!lengths.has(ticket)) {
      lengths.set(ticket, "open");
      lengths.set(ticket, minutes.get(ticket) + Math.max(0, ...dependants.get(ticket).map(lengthFrom)));
    }
    return lengths.get(ticket);
  };
  return lengthFrom;
};

const batchLists = (batches, tickets) => {
  if (!batches) return [tickets];
  const lists = Array.isArray(batches)
    ? batches
    : Object.entries(Object.groupBy(Object.keys(batches), (ticket) => batches[ticket]))
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .map(([, list]) => list);
  const inBatches = lists.flat().toSorted();
  if (inBatches.join() !== tickets.toSorted().join()) throw new Error("batches must name each ticket of the edges file once");
  return lists;
};

const mergesAndEnd = ({ finished, batches, checkMinutes, checkHoldsMerges }) => {
  const merged = new Map();
  let mergesOpenAt = 0;
  let end = 0;
  for (const batch of batches) {
    const mergeTimes = batch.map((ticket) => Math.max(finished.get(ticket) ?? Infinity, mergesOpenAt));
    batch.forEach((ticket, index) => merged.set(ticket, mergeTimes[index]));
    const checked = Math.max(...mergeTimes) + checkMinutes;
    end = Math.max(end, checked);
    if (checkHoldsMerges) mergesOpenAt = checked;
  }
  return { merged, end };
};

export const phaseMinutes = (schedule, policy, slots) => {
  const { edges, times, overheadMinutes, checkMinutes = 0 } = schedule;
  const { startOn = "merged", checkHoldsMerges = false } = policy;
  if (!["built", "merged"].includes(startOn)) throw new Error(`startOn is "built" or "merged", not "${startOn}"`);
  if (!(slots >= 1)) throw new Error(`a slot count is 1 or more, not ${slots}`);
  const tickets = [...edges.keys()];
  const batches = batchLists(schedule.batches, tickets);
  const minutes = minutesOf({ tickets, times, overheadMinutes }, policy);
  const chain = longestChainFrom(edges, minutes);
  const waiting = new Set(tickets.toSorted((a, b) => chain(b) - chain(a)));
  const finished = new Map();
  const progress = () => mergesAndEnd({ finished, batches, checkMinutes: schedule.batches ? checkMinutes : 0, checkHoldsMerges });
  let running = [];
  let now = 0;

  while (waiting.size || running.length) {
    const usableAt = startOn === "built" ? finished : progress().merged;
    const readyAt = (ticket) => Math.max(0, ...edges.get(ticket).map((blocker) => usableAt.get(blocker) ?? Infinity));
    for (const ticket of waiting)
      if (running.length < slots && readyAt(ticket) <= now) {
        waiting.delete(ticket);
        running.push({ ticket, end: now + minutes.get(ticket) });
      }
    const nextStarts = running.length < slots ? [...waiting].map(readyAt) : [];
    now = Math.min(...running.map(({ end }) => end), ...nextStarts);
    if (now === Infinity) throw new Error(`these tickets can never start, because a blocker sits in a later batch: ${[...waiting].join(", ")}`);
    for (const { ticket, end } of running) if (end <= now) finished.set(ticket, end);
    running = running.filter(({ end }) => end > now);
  }
  return progress().end;
};

export const readSchedule = (file) => {
  const schedule = JSON.parse(readFileSync(file, "utf8"));
  return { ...schedule, edges: readEdges(readFileSync(resolve(dirname(file), schedule.edges), "utf8")) };
};

export const table = (schedule) => {
  const { slots, policies } = schedule;
  const row = (cells) => `| ${cells.join(" | ")} |`;
  return [
    row(["Policy", ...slots.map((count) => `${count} jobs`)]),
    row(["---", ...slots.map(() => "---:")]),
    ...Object.entries(policies).map(([name, policy]) => row([name, ...slots.map((count) => `${(phaseMinutes(schedule, policy, count) / 60).toFixed(1)} h`)])),
  ].join("\n");
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error(usage);
    process.exitCode = 2;
  } else console.log(table(readSchedule(file)));
}

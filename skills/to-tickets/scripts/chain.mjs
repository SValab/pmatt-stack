import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { done: { type: "string" }, building: { type: "string" } } });
const [source] = positionals;
if (!source) {
  console.error(`usage: node chain.mjs <issues folder | edge file> [--done <NN,...>] [--building <NN,...>]
  An issues folder holds <NN>-<slug>.md files with a "Blocked by" line or section. An edge file holds one "<NN>: <blockers>" line per ticket.
  Prints the longest chain. With --done (merged) or --building (started or built), prints the tickets that can start next, in the order to start them.`);
  process.exit(2);
}

const blockedByText = (text) => {
  const line = /^\*\*Blocked by:?\*\*:?(.*)$/im.exec(text);
  if (line) return line[1];
  return /^## Blocked by\s*\n([\s\S]*?)(?=\n#|$(?![\s\S]))/im.exec(text)?.[1] ?? "";
};
const edgeFile = !statSync(source).isDirectory();
const raw = !edgeFile
  ? readdirSync(source).filter((name) => /^\d+-.*\.md$/.test(name)).map((name) => [/^\d+/.exec(name)[0], blockedByText(readFileSync(join(source, name), "utf8"))])
  : readFileSync(source, "utf8").split("\n").map((line) => /^\s*#?(\d+)\s*:(.*)$/.exec(line)).filter(Boolean).map((match) => [match[1], match[2]]);
if (!raw.length) {
  console.error(`no tickets in ${source}`);
  process.exit(1);
}

const withoutBracketedTitles = (text) => text.replace(/\([^)]*\)/g, "");
const itemsOf = (text) => withoutBracketedTitles(text).split(/[,;\n]|\band\b/).map((item) => item.replace(/^\s*(?:[-*]\s+)?(?:tickets?\s+)?#?/i, "").trim()).filter(Boolean);
const blockers = new Map(raw.map(([id, text]) => {
  if (/^\s*(?:[-*]\s+)?none\b/i.test(text) || (edgeFile && !text.trim())) return [id, []];
  const items = itemsOf(text);
  const prose = items.filter((item) => !/^\d+\b/.test(item));
  if (prose.length || !items.length) console.error(`${id}: no ticket number read from "${prose.join(", ") || "Blocked by"}"`);
  return [id, [...new Set(items.flatMap((item) => /^\d+\b/.exec(item) ?? []))]];
}));
const unknown = [...blockers].flatMap(([id, list]) => list.filter((blocker) => !blockers.has(blocker)).map((blocker) => `${id} is blocked by ${blocker}, which does not exist`));
if (unknown.length) {
  console.error(unknown.join("\n"));
  process.exit(1);
}

const dependents = new Map([...blockers.keys()].map((id) => [id, [...blockers].filter(([, list]) => list.includes(id)).map(([other]) => other)]));
const chains = new Map();
const chainFrom = (id, path = []) => {
  if (path.includes(id)) {
    console.error(`the tickets block each other: ${[...path.slice(path.indexOf(id)), id].join(" > ")}`);
    process.exit(1);
  }
  if (!chains.has(id)) {
    const longest = dependents.get(id).map((next) => chainFrom(next, [...path, id])).reduce((best, chain) => (chain.length > best.length ? chain : best), []);
    chains.set(id, [id, ...longest]);
  }
  return chains.get(id);
};
const ids = [...blockers.keys()];
const longest = ids.map((id) => chainFrom(id)).reduce((best, chain) => (chain.length > best.length ? chain : best), []);
const list = (text = "") => text.split(",").map((id) => id.trim()).filter(Boolean);

if (values.done !== undefined || values.building !== undefined) {
  const done = new Set(list(values.done));
  const building = new Set(list(values.building));
  const open = ids.filter((id) => !done.has(id) && !building.has(id)).sort((a, b) => chains.get(b).length - chains.get(a).length || a.localeCompare(b));
  const show = (id) => `  ${id}: ${chains.get(id).length - 1} deep behind it${blockers.get(id).some((blocker) => building.has(blocker)) ? `, on top of ${blockers.get(id).filter((blocker) => building.has(blocker)).join(", ")}` : ""}`;
  const ready = open.filter((id) => blockers.get(id).every((blocker) => done.has(blocker)));
  const stacked = open.filter((id) => !ready.includes(id) && blockers.get(id).every((blocker) => done.has(blocker) || building.has(blocker)));
  console.log(`Ready:\n${ready.map(show).join("\n") || "  none"}`);
  console.log(`Ready once the ticket under it is built:\n${stacked.map(show).join("\n") || "  none"}`);
} else {
  console.log(`${ids.length} tickets. Longest chain: ${longest.length}: ${longest.join(" > ")}`);
  console.log(`At equal ticket lengths, at most ${(ids.length / longest.length).toFixed(1)} tickets run at once on average, however many agents or machines there are.`);
}

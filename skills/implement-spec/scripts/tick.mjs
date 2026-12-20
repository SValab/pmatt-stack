import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";

class TickError extends Error {}

const normalize = (text) => text.replace(/\s+/g, " ").trim();
const CRITERION = /^(\s*[-*] \[)( |x|X)(\] )(.*)$/;
const ITEM = /^\s*[-*] (.*)$/;
const CHECKBOX = /^\[( |x|X)\] /;

const read = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new TickError(`No file ${file}.`);
    throw error;
  }
};

const sectionBounds = (lines, heading) => {
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) return null;
  const next = lines.findIndex((line, i) => i > start && /^#{1,2} /.test(line));
  return { start, end: next === -1 ? lines.length : next };
};

const section = (lines, heading) => {
  const bounds = sectionBounds(lines, heading);
  return bounds ? lines.slice(bounds.start + 1, bounds.end) : [];
};

const listItems = (lines) =>
  lines.reduce((items, line) => {
    const item = line.match(ITEM);
    if (item) return [...items, item[1]];
    if (items.length && /^\s+\S/.test(line)) return [...items.slice(0, -1), `${items.at(-1)} ${line.trim()}`];
    return items;
  }, []);

const localDate = (date = new Date()) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

const [ticketFile, ...reportFiles] = process.argv.slice(2);
if (!ticketFile || reportFiles.length === 0) {
  console.error("Usage: node tick.mjs <ticket.md> <report.md>...");
  process.exit(2);
}

try {
  const text = read(ticketFile);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  const reports = reportFiles.map((file) => ({ file, lines: read(file).split(/\r?\n/) }));

  const criterionLine = new Map(
    lines.flatMap((line, i) => {
      const match = line.match(CRITERION);
      if (!match) return [];
      const criterion = normalize(match[4]);
      const claim = criterion.split(" Fails when:")[0];
      return [[criterion, i], [claim, i]];
    }),
  );
  const lastReportDone = listItems(section(reports.at(-1).lines, "Done"))
    .map((item) => normalize(item).replace(CHECKBOX, ""))
    .filter((item) => item !== "none");
  const unmatched = lastReportDone.filter((item) => !criterionLine.has(item));
  if (unmatched.length) {
    throw new TickError(`No criterion in ${ticketFile} reads, word for word:\n${unmatched.map((item) => `- ${item}`).join("\n")}\n`);
  }
  const ticked = lastReportDone.filter((item) => lines[criterionLine.get(item)].match(CRITERION)[2] === " ");
  for (const item of ticked) lines[criterionLine.get(item)] = lines[criterionLine.get(item)].replace(CRITERION, "$1x$3$4");

  const notes = reports.flatMap(({ file, lines: report }) => {
    const body = section(report, "Comments").join("\n").trim();
    if (!body || body === "none") return [];
    const label = `${localDate()}. ${basename(file, extname(file))}:`;
    return [/^([-*|#>]|\d+\.) /.test(body) ? `${label}\n\n${body}` : `${label} ${body}`];
  });
  if (notes.length) {
    const bounds = sectionBounds(lines, "Comments");
    const noteLines = notes.flatMap((note) => ["", ...note.split("\n")]);
    if (bounds) {
      let end = bounds.end;
      while (end > bounds.start + 1 && lines[end - 1].trim() === "") end--;
      lines.splice(end, 0, ...noteLines);
    } else {
      while (lines.length && lines.at(-1).trim() === "") lines.pop();
      lines.push("", "## Comments", ...noteLines, "");
    }
  }

  if (ticked.length || notes.length) {
    writeFileSync(`${ticketFile}.tmp`, lines.join(eol));
    renameSync(`${ticketFile}.tmp`, ticketFile);
  }
  console.log(`${ticketFile}: ticked ${ticked.length} of ${lastReportDone.length} done, appended ${notes.length} comment(s).`);
} catch (error) {
  if (!(error instanceof TickError)) throw error;
  console.error(`${error.message} Nothing changed in ${ticketFile}.`);
  process.exit(1);
}

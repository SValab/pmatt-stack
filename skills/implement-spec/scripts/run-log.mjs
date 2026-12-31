import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { locked } from "./heavy-gate.mjs";

class RunLogError extends Error {}
const LONGEST_WAIT_FOR_READERS_MS = 10_000;

const escapePipes = (text) => text.replace(/\|/g, "\\|");
const toLine = (cells) => `| ${cells.map(escapePipes).join(" | ")} |`;
const cellsOf = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((text) => text.trim().replace(/\\\|/g, "|"));

const localDate = (date = new Date()) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

// A table is its header's column names and its rows of cells.
const column = ({ columns, section }, name) => {
  const index = columns.indexOf(name);
  if (index === -1) throw new RunLogError(`The ${section} table has no ${name} column.`);
  return index;
};
const rowFrom = (table, cellsByColumn) => table.columns.map((name) => cellsByColumn[name] ?? "");
const ticketsOf = (cell) => cell.split(",").map((ticket) => ticket.trim()).filter(Boolean);
const ruleRowIndex = (table, rule) => {
  const ruleColumn = column(table, "Rule");
  return table.rows.findIndex((row) => row[ruleColumn] === rule);
};
const agentRowIndex = (table, id) => {
  const idColumn = column(table, "Agent id");
  return table.rows.findIndex((row) => row[idColumn] === id);
};
const agentNamed = (table, name) => {
  const idColumn = column(table, "Agent id");
  const stateColumn = column(table, "State");
  const named = table.rows.filter((row) => row[idColumn] === name || row[idColumn].split(":")[1] === name);
  return named.findLast((row) => row[stateColumn] !== "not sent") ?? named.at(-1);
};

// Each command names its table and returns the table's new rows, or throws a RunLogError.
const commands = {
  "add-agent": {
    args: ["agent-id", "role", "ticket", "branch", "worktree", "stuck-after"],
    optional: ["plugin"],
    section: "Agents",
    apply: (table, [id, role, ticket, branch, worktree, stuckAfter, plugin]) => {
      if (agentRowIndex(table, id) !== -1) throw new RunLogError(`Agent ${id} is already in the Agents table.`);
      const seqColumn = column(table, "Seq");
      const seq = Math.max(0, ...table.rows.map((row) => Number(row[seqColumn]) || 0)) + 1;
      return [
        ...table.rows,
        rowFrom(table, {
          Seq: String(seq).padStart(2, "0"),
          "Agent id": id,
          Role: role,
          Ticket: ticket,
          Branch: branch,
          Worktree: worktree,
          State: "running",
          Started: localDate(),
          "Stuck after": stuckAfter,
          Plugin: plugin,
        }),
      ];
    },
  },
  "set-state": {
    args: ["agent-id", "state"],
    section: "Agents",
    apply: (table, [id, state]) => {
      const stateColumn = column(table, "State");
      const target = agentRowIndex(table, id);
      if (target === -1) throw new RunLogError(`No agent ${id} in the Agents table.`);
      return table.rows.map((row, i) => (i === target ? row.with(stateColumn, state) : row));
    },
  },
  agent: {
    args: ["agent-id or job"],
    section: "Agents",
    apply: (table, [name]) => {
      if (agentNamed(table, name)) return table.rows;
      throw new RunLogError(`No agent ${name} in the Agents table.`);
    },
    print: (table, rows, [name]) => {
      const row = agentNamed(table, name);
      return JSON.stringify(Object.fromEntries(table.columns.map((title, i) => [title, row[i]])));
    },
  },
  "add-merge": {
    args: ["ticket", "branch", "kind", "sha", "suite", "minutes"],
    section: "Merges",
    apply: (table, [ticket, branch, kind, sha, suite, minutes]) => [
      ...table.rows,
      rowFrom(table, { Ticket: ticket, Branch: branch, Kind: kind, Sha: sha, Suite: suite, Minutes: minutes }),
    ],
  },
  cite: {
    args: ["rule", "ticket"],
    section: "Rules cited",
    apply: (table, [rule, ticket]) => {
      const ticketsColumn = column(table, "Tickets");
      const target = ruleRowIndex(table, rule);
      if (target === -1) return [...table.rows, rowFrom(table, { Rule: rule, Tickets: ticket })];
      const tickets = ticketsOf(table.rows[target][ticketsColumn]);
      if (tickets.includes(ticket)) return table.rows;
      return table.rows.with(target, table.rows[target].with(ticketsColumn, [...tickets, ticket].join(", ")));
    },
    print: (table, rows, [rule]) => {
      const row = rows[ruleRowIndex({ ...table, rows }, rule)];
      return String(ticketsOf(row[column(table, "Tickets")]).length);
    },
  },
  rules: {
    args: [],
    section: "Rules cited",
    apply: (table) => table.rows,
    print: (table, rows) =>
      rows.length === 0
        ? "none"
        : rows.map((row) => `- ${row[column(table, "Rule")]} (tickets ${row[column(table, "Tickets")]})`).join("\n"),
  },
};

const usage = Object.entries(commands)
  .map(([name, { args, optional = [] }]) => `  node run-log.mjs <run-log.md> ${[name, ...args.map((a) => `<${a}>`), ...optional.map((a) => `[<${a}>]`)].join(" ")}`)
  .join("\n");
const [file, name, ...args] = process.argv.slice(2);
const command = commands[name];
const takes = (count) => count >= command.args.length && count <= command.args.length + (command.optional?.length ?? 0);
if (!file || !command || !takes(args.length)) {
  console.error(`Usage:\n${usage}`);
  process.exit(2);
}

// Windows answers EPERM while any program has the log open.
const replaceLog = async () => {
  for (const until = Date.now() + LONGEST_WAIT_FOR_READERS_MS; ; ) {
    try {
      return renameSync(`${file}.tmp`, file);
    } catch (error) {
      if (error.code !== "EPERM" || Date.now() > until) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
};

const runCommand = async () => {
  const text = readFileSync(file, "utf8");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  const heading = lines.indexOf(`## ${command.section}`);
  const header = lines.findIndex((line, i) => i > heading && line.startsWith("|"));
  const nextHeading = lines.findIndex((line, i) => i > heading && line.startsWith("## "));
  if (heading === -1 || header === -1 || (nextHeading !== -1 && header > nextHeading)) {
    throw new RunLogError(`No ${command.section} table in ${file}.`);
  }
  const firstRow = header + 2;
  let afterLastRow = firstRow;
  while (afterLastRow < lines.length && lines[afterLastRow].startsWith("|")) afterLastRow++;

  // A row the command returns unchanged is written back as its original line.
  const lineOfRow = new Map(lines.slice(firstRow, afterLastRow).map((line) => [cellsOf(line), line]));
  const table = { section: command.section, columns: cellsOf(lines[header]), rows: [...lineOfRow.keys()] };
  const rows = command.apply(table, args);
  if (rows !== table.rows) {
    lines.splice(firstRow, afterLastRow - firstRow, ...rows.map((row) => lineOfRow.get(row) ?? toLine(row)));
    writeFileSync(`${file}.tmp`, lines.join(eol));
    await replaceLog();
  }
  if (command.print) console.log(command.print(table, rows, args));
};

try {
  if (!existsSync(file)) throw new RunLogError(`No file ${file}.`);
  await locked(dirname(file), runCommand);
} catch (error) {
  if (!(error instanceof RunLogError)) throw error;
  console.error(`${error.message} Nothing changed in ${file}.`);
  process.exit(1);
}

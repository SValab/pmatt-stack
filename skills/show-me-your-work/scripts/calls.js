#!/usr/bin/env node
"use strict";

const fs = require("fs");

const INPUT_WIDTH = 110;

function toolCalls(record) {
  if (record?.type === "assistant" && Array.isArray(record.message?.content))
    return record.message.content.filter((block) => block?.type === "tool_use").map(({ name, input }) => ({ name, input: JSON.stringify(input ?? {}) }));
  const payload = record?.type === "response_item" ? record.payload : null;
  if (payload?.type === "custom_tool_call") return [{ name: payload.name, input: JSON.stringify(payload.input ?? "") }];
  if (payload?.type === "function_call") return [{ name: payload.name, input: (payload.arguments ?? "{}").replace(/\s*[\r\n]+\s*/g, " ") }];
  return [];
}

function calls(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      // The harness appends to a live transcript, so its last line can be half written.
      continue;
    }
    for (const { name, input } of toolCalls(record)) {
      rows.push([
        record.timestamp ?? "?",
        `#${rows.length + 1}`,
        name,
        input.length > INPUT_WIDTH ? `${input.slice(0, INPUT_WIDTH)}...` : input,
      ]);
    }
  }
  return rows;
}

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length > 0) {
  process.stderr.write("usage: calls.js <transcript.jsonl>\n");
  process.exit(1);
}
let text;
try {
  text = fs.readFileSync(path, "utf8");
} catch (error) {
  process.stderr.write(`calls.js: cannot read ${path}: ${error.message}\n`);
  process.exit(1);
}
for (const row of calls(text)) process.stdout.write(`${row.join("\t")}\n`);

#!/usr/bin/env node
"use strict";

const fs = require("fs");

const INPUT_WIDTH = 110;

function calls(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      // Claude Code appends to a live transcript, so its last line can be half written.
      continue;
    }
    if (record?.type !== "assistant" || !Array.isArray(record.message?.content)) continue;
    for (const block of record.message.content) {
      if (block?.type !== "tool_use") continue;
      const input = JSON.stringify(block.input ?? {});
      rows.push([
        record.timestamp ?? "?",
        `#${rows.length + 1}`,
        block.name,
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

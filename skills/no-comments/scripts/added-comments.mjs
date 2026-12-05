#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";

const C_QUOTES = ['"', "'", "`"];
const C_BLOCK = [["/*", "*/"]];
const HTML_BLOCK = [["<!--", "-->"]];
const SLASHES = { text: "//" };
const HASH = { text: "#", afterSpace: true };
const DASHES = { text: "--" };
const APOSTROPHE = { text: "'", afterSpace: true };
const REM = { text: "rem", atStart: true, word: true, caseless: true };

const SYNTAX = {
  c: { line: [SLASHES], block: C_BLOCK, quotes: C_QUOTES, escape: true },
  rust: { line: [SLASHES], block: C_BLOCK, quotes: ['"'], escape: true },
  css: { line: [], block: C_BLOCK, quotes: ['"', "'"], escape: true },
  scss: { line: [SLASHES], block: C_BLOCK, quotes: ['"', "'"], escape: true },
  markup: { line: [], block: HTML_BLOCK, quotes: [], escape: false },
  component: { line: [SLASHES], block: [...HTML_BLOCK, ...C_BLOCK], quotes: C_QUOTES, escape: true },
  hash: { line: [HASH], block: [], quotes: ['"', "'"], escape: true },
  powershell: { line: [HASH], block: [["<#", "#>"]], quotes: ['"', "'"], escape: false },
  sql: { line: [DASHES], block: C_BLOCK, quotes: ["'", '"'], escape: false },
  lua: { line: [DASHES], block: [["--[[", "]]"]], quotes: ['"', "'"], escape: true },
  haskell: { line: [DASHES], block: [["{-", "-}"]], quotes: ['"'], escape: true },
  vb: { line: [APOSTROPHE, REM], block: [], quotes: ['"'], escape: false },
  asp: { line: [APOSTROPHE, REM], block: HTML_BLOCK, quotes: ['"'], escape: false },
  batch: { line: [REM, { text: "::", atStart: true }], block: [], quotes: [], escape: false },
  ini: { line: [{ text: ";", atStart: true }, { text: "#", atStart: true }], block: [], quotes: [], escape: false },
  lisp: { line: [{ text: ";" }], block: [], quotes: ['"'], escape: true },
};

const EXTENSIONS = {
  c: ["js", "mjs", "cjs", "jsx", "ts", "mts", "cts", "tsx", "java", "c", "h", "cc", "cpp", "hpp", "cs", "go", "swift", "kt", "kts", "scala", "dart", "php", "groovy", "gradle", "jsonc", "json5", "proto"],
  rust: ["rs"],
  css: ["css"],
  scss: ["scss", "less", "sass"],
  markup: ["html", "htm", "xml", "svg", "xaml", "csproj", "vbproj", "config", "aspx", "ascx", "cshtml", "razor"],
  component: ["vue", "svelte", "astro"],
  hash: ["py", "rb", "sh", "bash", "zsh", "fish", "pl", "pm", "r", "yaml", "yml", "toml", "tf", "nix", "cmake", "mk", "dockerfile", "conf", "properties"],
  powershell: ["ps1", "psm1", "psd1"],
  sql: ["sql"],
  lua: ["lua"],
  haskell: ["hs", "elm"],
  vb: ["vb", "vbs", "bas", "cls", "frm", "ctl"],
  asp: ["asp", "inc", "asa"],
  batch: ["bat", "cmd"],
  ini: ["ini", "cfg", "editorconfig"],
  lisp: ["lisp", "el", "clj", "cljs", "scm"],
};

const BASENAMES = { Makefile: "hash", Dockerfile: "hash", ".gitignore": "hash", ".gitattributes": "hash", ".dockerignore": "hash" };

const BY_EXTENSION = new Map(Object.entries(EXTENSIONS).flatMap(([name, exts]) => exts.map((e) => [e, SYNTAX[name]])));

function syntaxFor(path) {
  const name = basename(path);
  if (BASENAMES[name]) return SYNTAX[BASENAMES[name]];
  return BY_EXTENSION.get(extname(name).slice(1).toLowerCase()) ?? null;
}

function lineMarkerAt(marker, text, i) {
  const slice = text.slice(i, i + marker.text.length);
  if ((marker.caseless ? slice.toLowerCase() : slice) !== marker.text) return false;
  if (marker.atStart && text.slice(0, i).trim() !== "") return false;
  if (marker.afterSpace && i > 0 && !/\s/.test(text[i - 1])) return false;
  if (marker.word && /\w/.test(text[i + marker.text.length] ?? "")) return false;
  return true;
}

function scanLine(text, syntax, openBlock) {
  let block = openBlock;
  let comment = openBlock !== null;
  let quote = null;
  for (let i = 0; i < text.length; ) {
    if (block) {
      const end = text.indexOf(block, i);
      if (end < 0) return { comment: true, block };
      i = end + block.length;
      block = null;
      continue;
    }
    const ch = text[i];
    if (syntax.escape && ch === "\\") {
      i += 2;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (syntax.quotes.includes(ch)) {
      quote = ch;
      i += 1;
      continue;
    }
    const opener = syntax.block.find(([open]) => text.startsWith(open, i));
    if (opener) {
      comment = true;
      block = opener[1];
      i += opener[0].length;
      continue;
    }
    if (syntax.line.some((m) => lineMarkerAt(m, text, i))) return { comment: true, block: null };
    i += 1;
  }
  return { comment, block };
}

function git(args) {
  const r = spawnSync("git", ["-c", "core.quotepath=false", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr.trim()}`);
  return r.stdout;
}

function unquote(path) {
  return path.startsWith('"') ? JSON.parse(path) : path;
}

const isShebang = (n, text) => n === 1 && text.startsWith("#!");

function diffComments(base) {
  const found = [];
  let syntax = null;
  let path = null;
  let n = 0;
  let block = null;
  for (const raw of git(["diff", "--merge-base", base, "--no-color", "--no-ext-diff"]).split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (line.startsWith("diff --git ")) {
      syntax = null;
      continue;
    }
    if (line.startsWith("+++ ")) {
      const target = unquote(line.slice(4));
      path = target === "/dev/null" ? null : target.replace(/^b\//, "");
      syntax = path ? syntaxFor(path) : null;
      continue;
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      n = Number(hunk[1]);
      block = null;
      continue;
    }
    if (!syntax || !/^[ +]/.test(line)) continue;
    const text = line.slice(1);
    const scanned = scanLine(text, syntax, block);
    block = scanned.block;
    if (line[0] === "+" && scanned.comment && !isShebang(n, text)) found.push(`${path}:${n}: ${text.trim()}`);
    n += 1;
  }
  return found;
}

function untrackedComments() {
  const found = [];
  for (const path of git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean)) {
    const syntax = syntaxFor(path);
    if (!syntax) continue;
    const content = readFileSync(path, "utf8");
    if (content.includes("\0")) continue;
    let block = null;
    content.split(/\r?\n/).forEach((text, i) => {
      const scanned = scanLine(text, syntax, block);
      block = scanned.block;
      if (scanned.comment && !isShebang(i + 1, text)) found.push(`${path}:${i + 1}: ${text.trim()}`);
    });
  }
  return found;
}

function main([base]) {
  if (!base) {
    process.stderr.write("Usage: node added-comments.mjs <base>\n");
    return 2;
  }
  if (spawnSync("git", ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]).status !== 0) {
    process.stderr.write(`added-comments: cannot resolve ${base} to a commit\n`);
    return 2;
  }
  const top = git(["rev-parse", "--show-toplevel"]).trim();
  process.chdir(top);
  const found = [...diffComments(base), ...untrackedComments()];
  if (found.length) process.stdout.write(found.join("\n") + "\n");
  return 0;
}

process.exitCode = main(process.argv.slice(2));

const FIELD = /^(?:#+ |\*\*)?(tests in no slice|breaks)\b/i;
const NEXT_PART = /^(?:#{1,2} |(?:\*\*)?(?:goal|ticket|branch|worktree|sha|result|checks|slices|full suite|self-review)\b[^:]{0,120}:)/i;
const NONE = /^\W*(?:$|(?:none|nothing|no(?: such| new)? tests?)\s*(?:$|[^\s\w]))/i;
const NO_BREAK = /\bno break\b/i;
const NOT_CAUGHT = /^[\s*-]*(?:survived|wrong failure|timed out|error)\b(?!.*\bcaught\b)/i;
const SHARE_OF_WORDS = 0.8;

const fieldsOf = (report) => {
  const fields = {};
  let lines;
  for (const line of report.split(/\r?\n/)) {
    const [, name] = FIELD.exec(line) ?? [];
    if (name) lines = fields[name.toLowerCase()] ??= [];
    else if (NEXT_PART.test(line)) lines = undefined;
    lines?.push(line);
  }
  return fields;
};

const testsIn = (field) => {
  const [title, ...listed] = field.join("\n").split(/^[-*] /m);
  if (listed.length) return listed.map((test) => test.split(/\n\s*\n/)[0]);
  const inline = title.replace(FIELD, "").replace(/^\W+/, "");
  return NONE.test(inline) ? [] : [inline];
};

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu));

const quotedIn = (text) => [...text.matchAll(/["“`]([^"”`]+)["”`]/g)].map(([, name]) => name);

const isOneCaught = (names, breaks) => {
  const caught = breaks.filter((line) => !NOT_CAUGHT.test(line)).map(wordsOf);
  return names.some((name) => {
    const words = [...wordsOf(name)];
    return words.length > 0 && caught.some((line) => words.filter((word) => line.has(word)).length >= words.length * SHARE_OF_WORDS);
  });
};

export const proofGaps = (report, { needsTheField = true } = {}) => {
  const { "tests in no slice": field, breaks = [] } = fieldsOf(report);
  if (!field && !needsTheField) return [];
  if (!field) return ["CHECK the report: it has no `Tests in no slice:` field. Look in `Slices:` and `Breaks:` for a new test that had no red run and caught no break"];
  return testsIn(field).flatMap((test) => {
    const text = test.replace(/\s*\n\s*(?:[-*] )?/g, " ").trim();
    const [, value] = /\bBreaks?:(.*)/i.exec(test) ?? [];
    if (value === undefined ? NO_BREAK.test(text) : NONE.test(value)) return [`UNPROVED ${text}`];
    if (isOneCaught(value === undefined ? quotedIn(text) : [...value.split(";"), ...quotedIn(value)], breaks)) return [];
    return [`CHECK ${text}: ${value === undefined ? "the line has no `Break:`" : "`Breaks:` does not list that break as caught"}`];
  });
};

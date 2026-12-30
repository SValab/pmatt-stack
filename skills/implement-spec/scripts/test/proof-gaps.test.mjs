import { test } from "node:test";
import assert from "node:assert/strict";
import { proofGaps } from "../proof-gaps.mjs";

const reportWith = (tests, breaks = "Breaks: 2 of 2 caught.\ncaught: no discount from ten items\n  not ok 3 - ten items get the discount\ncaught: a price loses its cents\n  expected 1 to equal 1.5") => `Result: done
Checks: pass
Slices: Started from abc
- A list shows prices
  - Red: not ok 1
${tests}
${breaks}
Full suite: not run
Self-review: nothing blocking, although \`basket.test.ts\` takes an empty basket

## Done
- Works.
`;
const TEN = '- `price.test.ts`, "ten items get the discount". Why: the code existed.';
const OTHER = '- `basket.test.ts`, "an empty basket has no total". Why: the review asked for it.';
const inField = (...lines) => ["Tests in no slice:", ...lines].join("\n");

test("a test in no slice that caught a listed break leaves no gap, however the report writes the two fields", () => {
  const caught = "no discount from ten items";
  const reports = {
    "no such test": reportWith("Tests in no slice: none"),
    "no such test, with a sentence": reportWith("Tests in no slice: None. Each new test had a red run."),
    "the result line of the script": reportWith(inField(`${TEN} Break: ${caught}`)),
    "nested lines and a quoted name": reportWith(inField('- `price.test.ts`, "ten items get the discount"', "  - Why: the code existed", `  - Break: "${caught}"`)),
    "headings": reportWith(`## Tests in no slice\n\n${TEN} Break: ${caught}\n`, `## Breaks\n\n- caught: ${caught}. \`not ok 3\``),
    "a list for each test file": reportWith(inField(`${TEN} Break: ${caught}`), `Breaks (output in \`breaks.log\`):\n- Caught by \`price.test.ts\`: a price loses its cents; No discount, from ten items.`),
    "one word less": reportWith(inField(`${TEN} Break: no discount from ten`)),
    "one of two breaks": reportWith(inField(`${TEN} Break: something else; ${caught}`)),
    "caught in a second run": reportWith(inField(`${TEN} Break: ${caught}`), `Breaks, first run:\nsurvived: ${caught}\n\nBreaks, second run:\ncaught: ${caught}`),
    "caught later, in the line that says it survived": reportWith(inField(`${TEN} Break: ${caught}`), `Breaks:\n- Survived at first: ${caught}. I made the assertion stronger, and the script caught it.`),
    "a sentence in place of the colon": reportWith(inField(`${TEN} Break: ${caught}`), `Breaks, 1 of 1 caught. The first run had a wrong name for the test, so I ran it once more with the right one, and the script then caught it.\n- caught: ${caught}`),
    "free words in place of the label": reportWith(inField(`- "ten items get the discount" was written after the code. It caught the break "${caught}".`)),
    "a break whose name starts with none": reportWith(inField(`${TEN} Break: none of the items is counted`), "Breaks:\ncaught: none of the items is counted"),
  };
  for (const [name, report] of Object.entries(reports)) assert.deepEqual(proofGaps(report), [], name);
});

test("a test in no slice that caught no break is unproved", () => {
  assert.deepEqual(proofGaps(reportWith(inField(`${TEN} Break: no discount from ten items`, `${OTHER} Break: none`))), [
    'UNPROVED `basket.test.ts`, "an empty basket has no total". Why: the review asked for it. Break: none',
  ]);
  assert.deepEqual(proofGaps(reportWith("**Tests in no slice:**\n\n- `basket.test.ts`, the empty basket\n  - Why: it needs the running app\n  - Break: None, because no slot was free")), [
    "UNPROVED `basket.test.ts`, the empty basket Why: it needs the running app Break: None, because no slot was free",
  ]);
});

test("free words that admit that no break ran are unproved too", () => {
  const admits = 'The test "ten items get the discount": I ran no break against it, only against "a price loses its cents".';
  assert.deepEqual(proofGaps(reportWith(inField(`- ${admits}`))), [`UNPROVED ${admits}`]);
});

test("a gap that the report leaves open is named with what to check", () => {
  const text = '`basket.test.ts`, "an empty basket has no total". Why: the review asked for it.';
  const notCaught = [`CHECK ${text} Break: an empty basket costs one: \`Breaks:\` does not list that break as caught`];
  const named = inField(`${OTHER} Break: an empty basket costs one`);
  assert.deepEqual(proofGaps(reportWith(named)), notCaught, "it is not listed");
  assert.deepEqual(proofGaps(reportWith(named, "Breaks:\n- survived: an empty basket costs one\n- caught: no discount from ten items")), notCaught, "it survived");
  assert.deepEqual(proofGaps(reportWith(inField(OTHER))), [`CHECK ${text}: the line has no \`Break:\``]);
  assert.deepEqual(proofGaps(reportWith("In no slice: two tests.")), [
    "CHECK the report: it has no `Tests in no slice:` field. Look in `Slices:` and `Breaks:` for a new test that had no red run and caught no break",
  ]);
});

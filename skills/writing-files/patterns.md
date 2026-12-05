# Slop patterns

Steps 4 and 5 of [SKILL.md](SKILL.md) use this file. The first two sections hold sentence and formatting rules. Each later entry names a pattern, shows it, and gives the fix. Apply the fix to the file you are checking.

## One reading per sentence

- Put "only" and "not" next to the word they change.
- Break long noun strings: "the script that checks the proto-import budget", not "the proto import budget check script".
- Make every "it", "they", "this", and "which" point at one noun, never a whole clause. Repeat the noun when unsure.
- Give every clause its verb, and keep "the", "a", and "that" where they fix the parse.
- Show what "and" and "or" join when a sentence can group two ways: "both...and", "either...or", "if...then".
- Write "a, b, or both", not "a/b" or "and/or". Write plurals without "(s)".
- Say up front that a list is partial, rather than ending it with "etc.".
- Use literal words, not idioms, Latin abbreviations, or metaphors: "for example", not "e.g.".
- Make text in parentheses a full grammatical unit, or give it its own sentence.

## Punctuation and formatting

- Join clauses with a period or a comma, not a semicolon or an em dash.
- Use a colon to introduce a list, a label, an example, or a quotation. After it, start in lowercase unless a proper noun, code, a quotation, or a full sentence follows.
- Write headings in sentence case, and make each carry the point ("Pick the mode first", not "Modes"). A task heading is a verb phrase, and a concept heading is a noun phrase. Use one h1 and skip no levels. Give a heading only to a section longer than a short paragraph.
- Use numbered lists for sequences and bullets for sets. Two sentences beat a two-item list. Introduce each list with a complete sentence, unless a heading right above names it. Keep items parallel.
- Put code, paths, commands, and flags in code font. Use bold for UI element names and a bullet's lead-in label.
- Use the serial comma.
- Make link text name the destination. Use relative links for files in the repo.
- Match the file's conventions for code-block indentation, list markers, and line wrapping.

## Words

Replace these with the plain word or the real mechanism:

- **Inflated words.** delve, foster, leverage, utilize, facilitate, empower, streamline, robust, cutting-edge, seamless, tapestry, realm, beacon, landscape, multifaceted, meticulous, intricate, paramount, pivotal, transformative, elevate, embark, supercharge, harness, showcase, underscore, garner, enhance, ever-evolving, game changer, paradigm shift.
- **Abstract metaphor nouns.** substrate, wedge, vector, locus, nexus, primitive (as a noun), surface (as in "API surface"), bedrock, scaffolding, modality, gold-plating, ratchet, evacuate (for moving code), endgame, north star, flywheel. "Ratchet" becomes the mechanism's name or "a limit that only goes down", "evacuate" becomes "move", and "endgame" becomes "the last phase".
- **Often-empty adverbs.** just, literally, honestly, simply, actually, truly, fundamentally, importantly, crucially, inherently, inevitably. Cut them unless they carry contrast or real uncertainty.
- **Procedure words.** "simply", "easy", "quickly", and "please" in an instruction. Cut them.
- **Filler phrases.** it's worth noting, it's important to note, at the end of the day, when it comes to, at its core, the reality is, in terms of, with regard to, in order to, going forward, due to the fact that, let's dive in. Cut them, or write "to", "because", or "about".

## Sentence patterns

- **Staged contrast.** "This is not X. It's Y." Say Y. A correction that names a wrong option the reader would plausibly pick stays: "Use `Join-Path`, not string concatenation."
- **Negative listing.** "Not a X. Not a Y. A Z." Say Z.
- **Throat-clearing.** "Here's the thing", "Let me be clear". Start with the point.
- **Faux insight.** "What most people get wrong". State the claim.
- **Colon reveal.** "The best part: it learns." Write "It learns from each run."
- **Rhetorical setup.** "What if I told you", or a question the next sentence answers. State the answer.
- **Superficial `-ing` clause.** "..., highlighting the team's commitment to quality." Give the consequence ("..., so users find old drafts without leaving the editor"), or cut it.
- **Importance puffery.** "Stands as a testament", "plays a vital role". State the fact.
- **Interpretive metadiscourse.** "The key point is", "As you can see", a redundant "In other words". Delete it, or give the fact that shows why.
- **Weasel attribution.** "Experts agree", "studies show". Name the source or cut the claim. When no source exists, ask the user.
- **Fake-strong verb.** "Serves as", "stands as", "boasts", "features". Use "is" or "has", or name what it does.
- **Synonym cycling.** "The agent reviews it. The assistant scores it." Repeat the one name.
- **Dramatic fragments.** "X. And Y. And Z." Write full sentences.
- **Robotic rhythm.** Three or more sentences or paragraphs with the same shape, or stacked short fragments. Merge or vary them.
- **Pre-announcing.** "We will soon support...". Document what exists now.
- **Fake-profound kicker.** A closing metaphor, aphorism, or mic-drop line. End on the last concrete sentence.
- **Recap ending.** "In conclusion", or a final paragraph that repeats the file. End on the last concrete point or the next action.
- **Chat residue.** "I hope this helps", "Let me know if", "Great question". Delete it.

## Formatting patterns

- **Emphasis bold.** Bold sprinkled mid-sentence. Remove it.
- **Inline-header list.** "**Performance:** Performance improved..." where the label repeats the line. Write prose. A bold lead-in that ends in a period and adds new detail stays.
- **Decorative formatting.** Emoji in headings or bullets, title-case headings, headings over one or two sentences. Remove it.
- **List for prose.** A bullet list where two sentences read better. Write the sentences.
- **Vague link text.** "Click here", "see more". Name the destination.
- **Em dashes and semicolons.** Replace each with a period or a comma, not with parentheses.

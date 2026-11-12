# Slop patterns

The check list for step 5 of [SKILL.md](SKILL.md). Each entry names a pattern, shows it, and gives the fix. Quoted examples show the pattern. Apply the fix to the file you are checking.

## Words

Replace these with the plain word or the real mechanism:

- **Inflated words.** delve, foster, leverage, utilize, facilitate, empower, streamline, robust, cutting-edge, seamless, tapestry, realm, beacon, landscape, multifaceted, meticulous, intricate, paramount, pivotal, transformative, elevate, embark, supercharge, harness, showcase, underscore, garner, enhance, ever-evolving, game changer, paradigm shift.
- **Abstract metaphor nouns.** substrate, wedge, vector, locus, nexus, primitive (as a noun), surface (as in "API surface"), bedrock, scaffolding, modality, gold-plating, ratchet, evacuate (for moving code), endgame, north star, flywheel. "Ratchet" becomes the mechanism's name or "a limit that only goes down". "Evacuate" becomes "move". "Endgame" becomes "the last phase".
- **Often-empty adverbs.** just, literally, honestly, simply, actually, truly, fundamentally, importantly, crucially, inherently, inevitably. Cut them unless they carry contrast or real uncertainty.
- **Procedure words.** "simply", "easy", "quickly", and "please" in an instruction. Cut them. A reader who found it easy would not be reading the steps.
- **Filler phrases.** it's worth noting, it's important to note, at the end of the day, when it comes to, at its core, the reality is, in terms of, with regard to, in order to, going forward, due to the fact that, let's dive in. Cut them, or use the short form: "to", "because", "about".

## Sentence patterns

- **Staged contrast.** "This is not X. It's Y." / "The question isn't X, it's Y." Say Y. A correction that names a wrong option the reader would plausibly pick is fine: "Use `Join-Path`, not string concatenation."
- **Negative listing.** "Not a X. Not a Y. A Z." Say Z.
- **Throat-clearing.** "Here's the thing", "Let me be clear", "The uncomfortable truth is". Start with the point.
- **Faux insight.** "What most people get wrong", "Here's what nobody tells you". State the claim.
- **Colon reveal.** "The best part: it learns." Write a plain sentence: "It learns from each run."
- **Rhetorical setup.** "What if I told you", "Think about it:", a question the next sentence answers. State the answer.
- **Superficial `-ing` clause.** "..., highlighting the team's commitment to quality." Replace it with the consequence ("..., so users find old drafts without leaving the editor"), or cut it.
- **Importance puffery.** "Stands as a testament", "marks a pivotal moment", "plays a vital role". State the fact: "It is the first paid product."
- **Interpretive metadiscourse.** "The key point is", "As you can see", "This distinction matters", a redundant "In other words". Delete the line, or replace it with the fact that shows why.
- **Weasel attribution.** "Experts agree", "studies show", "many argue". Name the source, or cut the claim. When no source exists, ask the user.
- **Fake-strong verb.** "Serves as", "stands as", "boasts", "features". Use "is" or "has", or name what it does.
- **Synonym cycling.** "The agent reviews it. The assistant scores it. The tool fixes it." Repeat the one name.
- **Dramatic fragments.** "X. And Y. And Z." / "That's it. That's the whole thing." Write full sentences.
- **Robotic rhythm.** Three or more sentences or paragraphs with the same shape, or stacked short fragments. Merge or vary them where it helps the point.
- **Pre-announcing.** "We will soon support...". Document what exists now.
- **Fake-profound kicker.** A closing metaphor, aphorism, or mic-drop line. Delete it and end on the last concrete sentence.
- **Recap ending.** "In conclusion", "Overall", or a final paragraph that repeats the file. End on the last concrete point or the next action.
- **Chat residue.** "I hope this helps", "Let me know if", "Great question", "Certainly!". Delete it. A file is read without the conversation that produced it.

## Formatting patterns

- **Emphasis bold.** Bold sprinkled mid-sentence. Remove it and let the sentence carry the weight.
- **Inline-header list.** "**Performance:** Performance improved..." where the label repeats the line. Convert it to prose.
- **Decorative formatting.** Emoji in headings or bullets, title-case headings, headings over one or two sentences. Remove it.
- **List for prose.** A bullet list where two sentences read better. Write the sentences.
- **Vague link text.** "Click here", "this link", "see more". Name the destination.
- **Em dashes and semicolons.** Replace each with a period or a comma.

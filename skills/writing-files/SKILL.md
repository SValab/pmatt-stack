---
name: writing-files
description: Prose standard for repo files that agents and people both read, such as docs, READMEs, GLOSSARY.md, CONTEXT.md, ADRs, skills, CLAUDE.md, AGENTS.md, PR descriptions, and commit messages. Use when writing or editing prose in such a file, or when asked to review a file for AI slop or unclear writing.
---

# Writing files

A repo file has two readers. A person reads it once, often tired, and needs the point on the first pass. An agent reads it on every run and does what the words say, literally. Both need plain words, real names, and sentences that read only one way.

## Jobs

- **Write.** Create a file or add new sections to one.
- **Edit.** Improve existing prose in place with the minimum effective edit. Keep the file's register, terms, and structure unless a rule below forces a change. A blunt README stays blunt, and an ADR keeps its author's view. If the caller names the parts to edit, change only those parts.
- **Review.** Report findings and leave the file unchanged. For each finding, give `path:line`, the pattern name, the quoted text, and a fix in a few words. Report patterns only, with no score and no guess about who wrote the text. Offer to apply the fixes.

## Steps

1. Read the whole file and the files it links to. Done when you can say the file's purpose and reader in one sentence.
2. Find the mode, using [Pick the mode first](#pick-the-mode-first-diátaxis). For an edit or review, find the mode the file already has. If the file mixes modes, report the mix and keep the structure unless the user asks for a split.
3. Collect the names the file needs: symbols, paths, commands, flags, and terms from the project glossary (`GLOSSARY.md`, `CONTEXT.md`, or similar, if one exists). Done when each thing the file mentions has exactly one name.
4. Write, edit, or review with the rules in this file.
5. Check the result against every pattern in [patterns.md](patterns.md) and every item in [Final check](#final-check). Fix each failure, then check again. Done when every item passes. For a review, done when every pattern has been checked against every line in scope.
6. Report. After a write or an edit, list what changed and why in a few lines. After a review, give the findings list.

## Rules above the rest

- **Cut every word that does no work.** If a sentence keeps its meaning without a word, cut the word. "In order to" becomes "to". "It is important to note that" becomes nothing.
- **Use the short, everyday word.** "Use" over "utilize", "help" over "facilitate", "do" over "perform". A long word earns its place only when it is more precise.
- **Leave correct sentences alone.** Rewording a correct sentence costs the reviewer a diff and costs the agent a stable wording. Change a sentence only when it breaks a rule.
- **Put the reader above the rules.** When a rule makes a sentence worse, fix the sentence another way or leave it. A sentence that follows every rule and still reads machine-written has failed.

## Names

- Take words from the codebase. Write the real symbol, file, flag, or command in code font, rather than a description of it.
- Give each thing one name across the file and its sibling docs, and repeat the noun. A person reads "the gate", "the check", and "the budget script" as three things, and an agent treats them as three.
- Use the words a developer says out loud: "move", "delete", "a limit that only goes down". A new term is fine when the file defines it at first use.
- Make every path, count, and tree true at the commit that lands it. Include the command that regenerates a count.
- Tell the agent what to do. A ban puts the banned behaviour into the agent's context and makes it more likely. Write "keep comments to one line" rather than a list of comment styles to avoid. Keep a prohibition only as a hard guardrail, and pair it with the target behaviour.

## Pick the mode first (Diátaxis)

Give each file one mode. Two questions pick it: Does the content inform action or understanding? Does it serve learning or work? Each pair of answers names a mode:

- Action and learning: tutorial.
- Action and work: how-to.
- Understanding and work: reference.
- Understanding and learning: explanation.

Diátaxis calls these two questions the compass. Ask them about a whole file to pick its mode, or about one sentence to find the file it belongs in. Each mode has its own rules:

- **Tutorial.** A lesson where the reader learns by doing. You are the teacher, and the learner's success is your job. Open with what the learner will build. Give every step a visible result, starting with the first step. Tell the learner what to expect: the output, the prompt change, the log line. Keep explanation to one clause and a link, so the lesson keeps moving. Keep every step concrete. Write the steps as commands: "First, run x. Now, run y."
- **How-to.** Steps to a goal. Start from a problem the reader has, rather than an operation the tool can perform. Assume competence and skip teaching. Keep to the actions, and link background, digressions, and full option lists. Allow forks and judgment: "If you want x, do y." Title the guide by the task: "How to calibrate the radar array" rather than "Radar array calibration".
- **Reference.** Facts for lookup. Keep to a dry description of the thing. State facts, options, limits, and errors completely and without hedging. Write a known gap as a fact: "Untested on PowerShell 5.1." Mirror the structure of the thing described, so a reader can move between the code and the doc. Put each fact where a reader looks for it first. Generate the reference from code where you can, so it stays true.
- **Explanation.** Discussion that answers why. Cover one bounded topic that a reader can follow away from the product. Write each title so it still reads with "About..." in front of it. Start from a real "why" question. Give context: design decisions, history, constraints, and alternatives. Opinion belongs here and in no other mode, so say what you make of the trade-offs. ADRs and design notes live here.

When you write a file, or when the user asks for a split, split mixed content and link the parts. Move each part to the file for its mode:

- A reference table goes in a reference file, and the tutorial links to it.
- Step-by-step teaching goes in a tutorial, and the reference file links to it.
- An argument about trade-offs goes in an explanation, and the how-to links to it.

Source: diataxis.fr, fetched 2026-07-18.

Instruction files for agents (skills, `CLAUDE.md`, `AGENTS.md`) are the exception to one mode per file. They combine how-to and reference. For their structure, use the `writing-for-agents` skill if it is installed. The sentence rules here still apply.

PR descriptions and commit messages have no mode. Every other rule applies. A reviewer should finish a PR body in under a minute, so link logs, SHA lists, and metric tables.

## Sentences

- Address the reader as "you", in the present tense. Use "will" only for things that happen later.
- Name the actor: "the compiler checks the types", "`Update-Version.ps1` writes the manifest". Code can be the actor. Use the passive only when the actor is unknown or irrelevant.
- Write instructions as commands, with the condition first: "To remove the folder, run `Remove-Item`." Put a warning before the step it guards.
- Write one instruction per sentence and one thought per sentence elsewhere. Past about 20 words for an instruction, or about 25 for anything else, check for two thoughts and split them. A long sentence that carries one thought and its condition can stay.
- Mix sentence lengths. A short sentence lands a point. A longer one carries a fact with its condition or consequence.
- Put the common case first and exceptions after.
- Hedge only real uncertainty, and name what is unknown. "Untested on PowerShell 5.1" beats "may not work in some environments".
- Be specific. "A column rename fails the build" beats "schema changes can cause issues". If a sentence could appear unchanged in another project's docs, it says nothing about this one.

## One reading per sentence

- Put "only" and "not" next to the word they change. "Only fails on growth" and "fails only on growth" mean different things.
- Break long noun strings. "The proto import budget check script" becomes "the script that checks the proto-import budget".
- Make every "it", "they", and "this" point at one noun. Repeat the noun when you are unsure. "This" and "which" point at a noun, and a whole clause is too vague a target.
- Give every clause its verb. "Phase 1 moves the converters and Phase 2 the runtime" becomes "Phase 1 moves the converters and Phase 2 moves the runtime".
- Keep "the", "a", and "that" where they fix the parse. "Remove backup file" reads two ways, and "Remove the backup file" reads one.
- Show what "and" and "or" join when a sentence can group two ways. Use "both...and", "either...or", and "if...then".
- Write "a, b, or both" in place of "a/b" or "and/or". Write plurals in full, without "(s)".
- Say up front that a list is partial, rather than ending it with "etc.".
- Use literal words in place of idioms, Latin abbreviations, and metaphors. "For example" beats "e.g.". A non-native reader, a translator, and an agent all parse plain constructions best.
- Make text in parentheses a full grammatical unit, or give it its own sentence.

## Punctuation and formatting

- End sentences with periods. Join clauses with a period or a comma rather than a semicolon or an em dash.
- Use a colon to introduce a list, a label, an example, or a quotation. After a colon, start in lowercase unless a proper noun, code, a quotation, or a full sentence follows.
- Write headings in sentence case, and make each heading carry the point ("Pick the mode" over "Modes"). A task heading is a verb phrase, and a concept heading is a noun phrase. Use one h1 per file and skip no levels. Give a heading only to a section longer than a short paragraph.
- Use numbered lists for sequences and bullets for sets. Two sentences of prose beat a two-item list. Introduce each list with a complete sentence. If the list sits directly under a heading that names it, skip that sentence. Keep items parallel.
- Put code, paths, commands, and flags in code font. Use bold for UI element names and for a bullet's lead-in label. Let sentence structure carry emphasis.
- Use the serial comma.
- Make link text name the destination: the page title or a short description. Use relative links for files in the repo.
- Match the file's existing conventions for code-block indentation, list markers, and line wrapping.

## Worked example

Before:

> Configuration of the proto import ratchet budget script parameters is performed via budget.json. Note that it's important to remember that running with --write, which updates the committed budget to reflect the current count, should only be done when lowering it. If exceeded, CI fails.

After:

> `budget.mjs` reads the committed budget from `budget.json` and counts the files that import protos. If the count exceeds the budget, CI fails. Run `budget.mjs --write` only to lower the budget.

The edit names the actor, replaces "ratchet" with the mechanism, cuts the filler, puts "only" next to "to lower", and gives each thought its own sentence.

## Final check

1. Could a tired engineer act on the file after one read? Could an agent follow it literally and get the intended result?
2. Is the file one mode, with links where it meets another mode? For an edit, did you report a mixed file and split it only if the user asked?
3. Does each thing have one name, and is every symbol, path, and count real at this commit?
4. Does each sentence read only one way?
5. Is every instruction a command with its condition in front?
6. Did the edit stay in scope and leave correct sentences as they were?
7. Does the file keep its existing register, terms, and structure, except where a rule forced a change?
8. Does every claim, number, and example come from the source or the codebase? When the text needs one you cannot find, ask the user.

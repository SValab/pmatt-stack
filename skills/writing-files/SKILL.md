---
name: writing-files
description: Prose standard for repo files that agents and people both read, such as docs, READMEs, GLOSSARY.md, CONTEXT.md, ADRs, skills, CLAUDE.md, AGENTS.md, PR descriptions, and commit messages. Use when writing or editing prose in such a file, or when asked to review a file for AI slop or unclear writing.
---

# Writing files

A repo file has two readers. A person reads it once, often tired, and needs the point on the first pass. An agent reads it on every run and does what the words say, literally.

## Jobs

- **Write.** Create a file or add sections to one.
- **Edit.** Improve prose in place with the smallest edit that works. Keep the file's register, terms, and structure unless a rule forces a change. A blunt README stays blunt, and an ADR keeps its author's view. If the caller names the parts to edit, change only those parts.
- **Review.** Leave the file unchanged. For each finding, give `path:line`, the pattern name, the quoted text, and a short fix. Give no score and no guess about who wrote the text. Offer to apply the fixes.

## Steps

1. Read the whole file and the files it links to. Done when you can say its purpose and reader in one sentence.
2. Find the mode with [Pick the mode first](#pick-the-mode-first-diátaxis). For an edit or a review, find the mode the file already has. If the file mixes modes, report the mix and keep the structure unless the user asks for a split.
3. Collect the names the file needs: symbols, paths, commands, flags, and terms from the project glossary (`GLOSSARY.md`, `CONTEXT.md`, or similar). Done when each thing the file mentions has exactly one name.
4. Write, edit, or review with the rules in this file and in [patterns.md](patterns.md).
5. Check the result against every pattern in [patterns.md](patterns.md) and every item in [Final check](#final-check). Fix each failure and check again. Done when every item passes. For a review, done when every pattern has been checked against every line in scope.
6. Report. After a write or an edit, list what changed and why in a few lines. After a review, give the findings.

## Rules above the rest

- Cut every word that does no work. "In order to" becomes "to".
- Use the short, everyday word: "use", not "utilize". A long word earns its place only when it is more precise.
- Leave correct sentences alone.
- When a rule makes a sentence worse, fix the sentence another way or leave it. A sentence that follows every rule and still reads machine-written has failed.

## Names

- Write the real symbol, file, flag, or command in code font, not a description of it.
- Give each thing one name across the file and its sibling docs, and repeat the noun.
- Use the words a developer says out loud: "move", "delete", "a limit that only goes down". Define a new term at first use.
- Make every path, count, and tree true at the commit that lands it. Include the command that regenerates a count.
- Tell the agent what to do: "keep comments to one line", not a list of comment styles to avoid. A ban puts the banned behaviour in the agent's context. Keep a prohibition only as a hard guardrail, paired with the target behaviour.

## Pick the mode first (Diátaxis)

Give each file one mode. Ask whether the content informs action or understanding, and whether it serves learning or work. Ask about a whole file to pick its mode, or about one sentence to find the file it belongs in.

- **Tutorial: action and learning.** Say what the learner will build. Give every step a visible result from the first step on, and say what the learner should see: the output, the prompt change, the log line. Keep explanation to one clause and a link. Write steps as commands: "First, run x. Now, run y."
- **How-to: action and work.** Start from the reader's problem, not an operation the tool can do. Assume competence. Keep to the actions, and link background and full option lists. Allow forks: "If you want x, do y." Title the guide by the task.
- **Reference: understanding and work.** Only describe. State facts, options, limits, and errors completely, without hedging. Write a known gap as a fact: "Untested on PowerShell 5.1." Mirror the structure of the thing described. Generate the reference from code where you can.
- **Explanation: understanding and learning.** Cover one bounded topic from a real "why" question, with titles that still read with "About..." in front. Give design decisions, history, constraints, and alternatives. Opinion belongs here and nowhere else, so say what you make of the trade-offs. ADRs live here.

When you write a file, or the user asks for a split, move each mixed part to the file for its mode and link it: a reference table to a reference file, step-by-step teaching to a tutorial, an argument about trade-offs to an explanation.

Agent instruction files (skills, `CLAUDE.md`, `AGENTS.md`) combine how-to and reference. Take their structure from the `writing-for-agents` skill if it is installed. The sentence rules still apply.

PR descriptions and commit messages have no mode. Every other rule applies. Make a PR body readable in under a minute: link logs, SHA lists, and metric tables.

## Sentences

- Address the reader as "you", in the present tense. Use "will" only for things that happen later.
- Name the actor: "the compiler checks the types". Code can be the actor. Use the passive only when the actor is unknown or beside the point.
- Write instructions as commands. Put the condition first ("To remove the folder, run `Remove-Item`.") and a warning before the step it guards.
- Write one instruction per sentence and one thought per sentence elsewhere. Past about 20 words for an instruction, or 25 for anything else, split off any second thought. A long sentence that carries one thought and its condition stays.
- Mix sentence lengths.
- Put the common case first.
- Hedge only real uncertainty, and name what is unknown.
- Be specific: "a column rename fails the build", not "schema changes can cause issues". Cut a sentence that could appear unchanged in another project's docs.

## Final check

1. Could a tired engineer act on the file after one read, and an agent follow it literally to the intended result?
2. Is the file one mode, with links where it meets another? For an edit, did you report a mixed file and split it only if the user asked?
3. Does each thing have one name, and is every symbol, path, and count real at this commit?
4. Does each sentence read only one way?
5. Is every instruction a command with its condition in front?
6. Did the edit stay in scope, leave correct sentences alone, and keep the file's register, terms, and structure except where a rule forced a change?
7. Does every claim, number, and example come from the source or the codebase? When the text needs one you cannot find, ask the user.

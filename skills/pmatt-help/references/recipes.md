# Prompts worth copying

Swap in the real paths, skills, and done checks. Informal wording works. Each command takes the `pmatt-stack:` prefix.

## Understand

- `/pmatt-stack:pmatt-mode read <thread>. restate the underlying issue in your own words, in plain english.`
- `/pmatt-stack:sharpen <the prompt you're about to send>`
- `/pmatt-stack:pmatt-mode investigate why <symptom>. give me what we know, what data you used, and your best hypotheses. don't change any code yet.`
- `use how to understand <subsystem>. then use why to find out why it broke recently.`
- `/pmatt-stack:recall my work on <topic> from last week, then read <issue>.`
- `/pmatt-stack:explain why you implemented it this way and not <other way>. what did you trade off?`
- `/pmatt-stack:pmatt-mode take over this branch. read the decision log, find what's done, and continue. don't redo finished work.`

## Build

- Bug: `/pmatt-stack:pmatt-mode <symptom>. repro first, then fix and verify.`
- Bug in an app: `/pmatt-stack:pmatt-mode repro this with /verify-<app>. if it repros on main, fix it and show me a video as proof.`
- Hard bug: `/pmatt-stack:diagnosing-bugs <symptom>. build a loop that goes red on this bug first.`
- Feature: `/pmatt-stack:pmatt-mode add <behavior>. <current output> stays byte-identical. verify both.`
- Refactor: `/pmatt-stack:pmatt-mode move <code> into one module, zero behavior change. record the current output first and prove it's unchanged after.`
- Perf: `/pmatt-stack:pmatt-mode <operation> takes <time> on <fixture>. trace it, fix the measured cause, show me before and after.`

## Design and plan

- `/pmatt-stack:pmatt-mode prototype a few options for <feature>. take screenshots or videos for me to compare.`
- `/pmatt-stack:pmatt-mode we need <feature>. architect it first, and answer open questions with prototypes. let me review before proceeding.`
- `/pmatt-stack:grill-with-docs <idea>`, then `/pmatt-stack:to-spec` and `/pmatt-stack:to-tickets` in the same session.
- `/pmatt-stack:wayfinder <huge, foggy goal>`
- `ask arena for a second opinion on this thread and our approach.`

## Review and ship

- `/pmatt-stack:interrogate the whole branch, but skeptically. don't change anything yet. no nitpicks unless it's a real bug or regression.` Read the Dropped list too.
- `/pmatt-stack:code-review since main.`
- `/pmatt-stack:create-formal-verification-skill prove <property> holds in <module>, even when <steps> interleave or retry.` After merges or refactors in that code: `/pmatt-stack:maintain-formal-verification-skill`.
- `/pmatt-stack:swarm check every package under <dir> against its check script. one worker per package. one report.`
- `/pmatt-stack:pmatt-mode open the pr. small ordered commits, evidence in the description.`
- `/pmatt-stack:pmatt-mode babysit this pr. get it green.` For status only: `/pmatt-stack:pmatt-mode check on pr <number>. anything outstanding?`
- `/pmatt-stack:pmatt-mode land the stack.`

## Away and back

- `/pmatt-stack:pmatt-mode I'm going to bed. <goal> in a fresh worktree off <base>. done means <checks>. keep a decision log. don't ask me before committing. run until done. if you're truly stuck after a few hours, stop and write up why.`
- `/pmatt-stack:show-me-your-work catch me up on what you did last night.` Read its Attention section first.
- `/pmatt-stack:ketchup` catches you up on this session since your last message and lists every call that waits on you.
- `/pmatt-stack:pmatt-mode full autopilot on this queue. each item is independent.`
- `/pmatt-stack:pmatt-mode autopilot these changes, but don't merge. I'll land them.`
- `/pmatt-stack:retro capture what we learned so the next run doesn't repeat it.` Approve only edits that change a future decision.
- `/pmatt-stack:wait-what` re-pitches the last reply in plain words.

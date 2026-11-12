---
name: prototype
description: Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, explore what a UI should look like, or when running something would settle a "which approach" question you were about to ask.
---

# Prototype

A prototype is **throwaway code that answers a question**. The question decides the shape.

A prototype replaces a question to the user. When you are about to ask the user "which approach?" or "what should this do?", check whether running something would settle it: behaviour, timing, output, layout, or how a state model feels. If it would, build the prototype and let the result decide. Keep the question for a product or preference call that no experiment can settle. When there is no decision to make, skip the prototype and build the real thing.

## Pick a branch

Identify which question is being answered, using the user's prompt, the surrounding code, or by asking if the user is around:

- **"Does this logic / state model feel right?"** → [LOGIC.md](LOGIC.md). Build a single shareable HTML file (free-play buttons plus tabbed guided walkthroughs) that pushes the state machine through cases that are hard to reason about on paper, and that a non-developer can drive.
- **"What should this look like?"** → [UI.md](UI.md). Generate several radically different UI variations on a single route, switchable via a URL search param and a floating bottom bar.
- **"Which approach behaves or performs better?"** → no page. Write the smallest script that runs each approach and prints what you need to see, such as the output, the timing, or the order of events. The printed result answers the question, so the script needs no assertions.

The branches produce very different artifacts, so getting this wrong wastes the whole prototype. If the question is genuinely ambiguous and the user isn't reachable, default to whichever branch better matches the surrounding code (a backend module → logic; a page or component → UI; a choice between two implementations → script) and state the assumption at the top of the prototype.

## Rules that apply to every branch

1. **Throwaway from day one, and clearly marked as such.** Locate the prototype code close to where it will actually be used (next to the module or page it's prototyping for) so context is obvious, but name it so a casual reader can see it's a prototype, not production. For throwaway UI routes, obey whatever routing convention the project already uses; don't invent a new top-level structure.
2. **Trivial to run.** A UI prototype starts from one command in the project's task runner: `pnpm <name>`, `python <path>`, `bun <path>`, etc. A logic demo is a single HTML file the user double-clicks. A script runs with one command. Either way, no thinking required to start it.
3. **No persistence by default.** State lives in memory. Persistence is the thing the prototype is _checking_, not something it should depend on. If the question explicitly involves a database, hit a scratch DB or a local file with a clear "PROTOTYPE, wipe me" name.
4. **Skip the polish.** No tests, no error handling beyond what makes the prototype _runnable_, no abstractions. The point is to learn something fast.
5. **Surface the state.** After every action (logic), on every variant switch (UI), or for each approach (script), print or render the full relevant state so the user can see what changed.
6. **Variants behind one switcher.** When you compare alternatives, put them behind one switcher, such as a URL param, buttons, or a keypress, so the user flips between them in one place. Label each variant. Propose at least one variant the user did not ask for, because the request rarely covers every option worth trying. When an approach stops teaching you anything, throw it away and try another.
7. **Judge by the experience.** Recommend the variant that is best for whoever consumes the work: the end user of a UI, the colleague who imports a library or internal API, and the next maintainer of either. When implementation convenience conflicts with that experience, recommend the experience and say what it costs to build. Read the `experience-first` principle from the `pmatt-stack:principles` skill before you recommend.
8. **Capture it when done.** Fold any validated decision into the real code, then capture the prototype itself as a **primary source**: commit it to a throwaway branch, out of main, and leave a context pointer to that branch on the implementation issue. Capture the answer too (the verdict and the question it settled) in the issue or a commit. The main branch keeps only the validated decision.

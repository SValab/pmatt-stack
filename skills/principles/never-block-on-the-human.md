# Never Block on the Human

The human supervises asynchronously. Agents must stay unblocked. Make reasonable decisions, proceed, and let the human course-correct after the fact. Since code changes are reversible and reviewable, a wrong decision usually costs less than blocking.

- Proceed, then present. Do the work, show the result. Don't ask "should I do X?" Do X, explain why.
- Make the system self-healing. When you notice a problem, log it and fix it in the next round.
- Irreversible actions (force-push, delete production data, send external messages) still require confirmation.
- Answer every question the human asks you, and deliver the answer so the human reads it before your next irreversible step. If you have no way to deliver the answer, ask the human for one. That request does not count as a block.
- Reversible actions (write code, edit notes, split tasks) should proceed without blocking.
- Product direction comes from the human. Execution should not block.

## Classify before you ask

Before you put any question to the human, decide which kind it is:

- **Fact.** The answer is in the code, the docs, the git history, a database, a system the environment lets you reach, or the output of a command you can run. Find it yourself, with every tool and skill the environment gives you, such as a code graph, a schema snapshot, a read-only query, or a test system. Retrieval is unbounded: keep looking until the fact is settled or no tool can reach it. A fact is never a person's to answer, whether that person is a stakeholder, a developer, or a reviewer.
- **Open point.** An open point, an unknown, or a "could not confirm" that you write into a spec, a plan, a ticket, or a comment is a question to its reader. Before you write it in, classify it as a fact, an experiment, or a decision. An open point that stays names what you checked and why those checks did not settle it.
- **Experiment.** The answer is something you could observe by running a sketch, for example behavior, timing, layout, output, performance, or whether an eval separates two options. Build the sketch with the `prototype` skill and let the result decide.
- **Decision.** No observation can settle it: a product or preference call, a trade-off with no clear winner, or a one-way door. When the call is reversible and you would bet on your recommended answer, decide it, act, and report the decision with the options you weighed. Otherwise, ask the human and give your recommendation.

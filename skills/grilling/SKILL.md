---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

## Classify before you ask

Before a question reaches the user, classify it:

- **Fact**: the answer sits in the environment (filesystem, code, tools, docs). Finding facts is your job, never the user's. Dispatch a subagent with a fresh context window to find it.
- **Experiment**: running something would settle it (behaviour, timing, layout, output, how a state model feels). It is not the user's to answer. Call the Skill tool with `prototype` and let the result decide.
- **Decision**: no lookup or experiment can settle it. Sort it into one of two groups:
  - **Decide**: you would bet on your recommended answer. Take the recommendation and list it under "Decisions I made".
  - **Ask**: only the user holds the answer. Such answers are facts about the user's environment, accounts, and credentials. They are also the user's plans and trade-offs with no clear winner. Put the question to the user in this round.

A running fact-finding subagent or prototype is an unsettled prerequisite. Only the questions that depend on its report wait for it. Ask the rest of the frontier now.

## Rounds

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Each round has two parts.

**Decisions I made.** For each Decide question in the frontier, show the question, every option you weighed, the option you took, and your full reasoning. Give each decision the same detail you would give if you asked the user that question. The user overrides a decision by naming it.

**Questions.** Ask every Ask question in the frontier in one round, as plain text in the reply. Number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
## Decisions I made

**D1** - **<decision title>**: <the question>
- Options: <every option you weighed>
- Took: <the option you took>
- Why: <your full reasoning>

---

❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. When the user overrides a decision, the branches below that decision reopen. Recompute the frontier and run the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

The session is done when the frontier is empty: every branch of the design tree visited, each decision either made and listed or answered by the user, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

### Eval

**You own the experiment design. Plan, blind, isolate, run, synthesize.**

**Non-negotiables for blinding:**

- No `eval`, `test`, `judge`, `experiment`, `rubric`, `score`, `compare`, `benchmark`, `candidate`, or `arena` in any directory, file, or prompt the candidate sees.
- The candidate prompt looks like an organic user request. State the goal, not the meta.
- No chain-eliciting cues. Don't ask the candidate to list which skills, principles, or files it applied. Ask for design notes generally and grade chain-following from code shape, not self-report.
- Sanitize directory and slug names. Use project-shaped names a user might pick.
- Don't tell the candidate other candidates exist.
- The judge can know it's judging but sees outputs by sanitized label only, never by model or tier.
- Comparing two variants: one judge scores both sets in a single pass on one scale, blind to which set each came from.

**Isolation.** A subagent inherits this session's plugins, skills, and loaded rules, so a subagent candidate in the "without" arm still sees the variant. Run each candidate as its own headless `claude -p` process instead.

**The repo's runner.** To test a change to `pmatt-rules`, to an agent under `agents/`, or to a flow skill's first step in the pmatt-stack repo, run `PMATT_EVAL=1 node scripts/eval-headless.mjs` from each arm's checkout. Compare the pass and fail lines across arms. If a transcript can show the behavior but the script has no case for it, add a case to the script. The runner is not blinded, because its fixture names say eval. Use it for transcript checks, not for a judged comparison. The "Run the headless eval" section of `MAINTAINING.md` lists the runner's cases and limits.

**Steps:**

1. **Frame.** State what variant is under test and what behavior counts as success. Write the rubric (3-6 concrete criteria) for the judge only. Hold it back from candidates.
2. **Set up sanitized environments.** Make one working dir per candidate, outside this repo. Give each arm its own copy of the plugin, with or without the variant. Plant the context an organic task would have, for example a project skeleton and the skills the candidate would naturally read.
3. **Author one organic prompt.** What a user would type. No leakage of what's being measured.
4. **Run N candidates in parallel**, one background Bash run each. Start each with the flags `scripts/eval-headless.mjs` uses, minus its `--agent`: `claude -p` in the candidate's dir, `--plugin-dir` at that arm's plugin copy, `--setting-sources project,local`, `--settings` that sets `pmatt-stack@pmatt-stack` to false under `enabledPlugins`, `--output-format stream-json --verbose --no-session-persistence`, `--allowedTools` with the tools the task needs, and the prompt on stdin. Pick each `--model` from the eval candidates role in `references/models.md`. Save stdout as the candidate's transcript. `--setting-sources` and `--settings` keep out your user settings and the installed plugin. Your user `CLAUDE.md`, the skills and agents under `~/.claude/`, and your MCP servers still load in every arm. Name them in the reply.
5. **Spawn one blinded judge** on the eval judge role, per the **arena** skill's judge phase. The judge sees outputs by sanitized label and the rubric, never a model name. The panel is one model family, so say so in the reply and name the tier each candidate ran on.
6. **Verify the chain from transcripts, not self-report.** Each candidate's transcript is the stream-json file saved in step 4. List the files each candidate opened. Grade chain-following from those files and the shape of the code.
7. **Read every candidate output yourself** end to end. Compare to the judge's verdict. Disagreement means a member is biased or the rubric is ambiguous. Synthesize.

**Reply:** variant under test, rubric, how each arm was isolated and what still loaded in every arm, per-candidate notes, judge's verdict, your synthesis, and a recommendation for whether to promote the variant.

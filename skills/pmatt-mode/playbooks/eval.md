### Eval

**You own the experiment design. Plan, blind, run, synthesize.**

**Non-negotiables for blinding:**

- No `eval`, `test`, `judge`, `experiment`, `rubric`, `score`, `compare`, `benchmark`, `candidate`, or `arena` in any directory, file, or prompt the candidate sees.
- The candidate prompt looks like an organic user request. State the goal, not the meta.
- No chain-eliciting cues. Don't ask the candidate to list which skills, principles, or files it applied. Ask for design notes generally and grade chain-following from code shape, not self-report.
- Sanitize directory and slug names. Use project-shaped names a user might pick.
- Don't tell the candidate other candidates exist.
- The judge can know it's judging but sees outputs by sanitized label only, never by model or tier.
- Comparing two variants: one judge scores both sets in a single pass on one scale, blind to which set each came from.

**Steps:**

1. **Frame.** State what variant is under test and what behavior counts as success. Write the rubric (3-6 concrete criteria) for the judge only. Hold it back from candidates.
2. **Set up sanitized environments.** Per-candidate working dir with the variant in place. Plant any context an organic task would have: a project skeleton, the skills the candidate would naturally read.
3. **Author one organic prompt.** What a user would type. No leakage of what's being measured.
4. **Spawn N parallel candidates** per the **arena** skill's runner phase, on the eval candidates role in `references/models.md`. Each works in its own sanitized dir. Same prompt to each.
5. **Spawn one blinded judge** on the eval judge role, per the **arena** skill's judge phase. The judge sees outputs by sanitized label and the rubric, never a model name. The panel is one model family, so say so in the reply and name the tier each candidate ran on.
6. **Verify the chain from transcripts, not self-report.** Each candidate's transcript is a `.jsonl` file under `~/.claude/projects/<slug>/`, where `<slug>` is this workspace's path with every character other than a letter, a digit, or `-` changed to `-` (`C:\Development\my_app` becomes `C--Development-my-app`). Subagent transcripts sit in `<session>/subagents/`. Read only this workspace's folder. Never glob across `~/.claude/projects/*/`, which reads private chats from unrelated projects. Look at which files each candidate actually opened. Grade chain-following from the files it really read plus the shape of the code, never from the candidate's own claims.
7. **Read every candidate output yourself** end to end. Compare to the judge's verdict. Disagreement means a member is biased or the rubric is ambiguous. Synthesize.

**Reply:** variant under test, rubric, per-candidate notes, judge's verdict, your synthesis, and a recommendation for whether to promote the variant.

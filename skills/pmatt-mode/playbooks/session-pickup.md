### Session pickup

**You own the resume point. Read the prior trail, don't redo it.**

1. Locate the prior trail: a handoff in `.scratch/handoff.md`, a resume note in `.scratch/resume/`, a pushed branch, or a Claude Code transcript. Transcripts are `.jsonl` files under `~/.claude/projects/<slug>/`, where `<slug>` is this workspace's path with every character other than a letter, a digit, or `-` changed to `-`. For example, `C:\Development\my_app` becomes `C--Development-my-app`. The newest `.jsonl` file in that folder is the current session, and `<session>/subagents/` holds its subagents. Read only this workspace's folder. Never glob across `~/.claude/projects/*/`, because that glob reads private chats from unrelated projects. Read the last messages first, then scan back for the decision points. Parse a long transcript in a subagent on the artifact reducer role (the `guard-the-context-window` principle), and keep the reduced timeline in the main thread.
2. Reconstruct operational state. The branch and worktree, what already landed (`git log`, `git diff` against the base), the open tasks, the decisions made. The prior trail is authoritative input. Resist the bias to re-derive it.
3. Diff done vs pending. Compare what shipped against what was planned, name the resume point, do not re-run the prior repro or redo completed work. A "let me verify from scratch" pass means you're treating the trail as untrustworthy when it's authoritative.
4. Route the remaining work to the matching playbook and pick the verdict: continue the execution, ship a finished recommendation, ratify or override a prior conclusion, or postmortem a failed run. The pickup playbook ends here. The routed playbook owns the rest.
5. Verify the inherited claims against the original goal on the real artifact (the `prove-it-works` principle). A passing prior self-report is not the proof.

**Reply:** where the prior agent stopped, what you inherited vs redid (ideally nothing redone), the resume point, and the outcome.

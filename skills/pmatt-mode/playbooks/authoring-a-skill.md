### Authoring or modifying a skill

**You own the skill's voice.**

1. Run **writing-for-agents** for the body and the invocation choice.
2. Run **skill-descriptions** for the frontmatter description.
3. Run `writing-files` on the SKILL.md and on every reference file you wrote.
4. Validate the skill: frontmatter `name` equals the folder, the description follows **skill-descriptions**, referenced files exist, and cross-skill references name a skill rather than a path. When the skill lives in the pmatt-stack repo, run `node scripts/check-skills.mjs skills/<name>` from the repo root and fix every finding.
5. If the change is structural, write test cases. If it is subjective, skip them. To test whether the change improves agent behavior, run the Eval playbook.
6. Run the Opening a PR playbook.

When in doubt, delete. Keep only prose that changes a decision. Point at structural sources, such as types, READMEs, and config, as the `encode-lessons-in-structure` principle says. Delegate to other skills by name. Don't restate them. If you keep hitting a workflow that no skill captures, propose a new skill.

**Reply:** a summary of the skill, the key design decisions, and the validation output.

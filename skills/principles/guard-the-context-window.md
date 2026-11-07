# Guard the Context Window

When context is filling up with large outputs, long files, repeated reads, or fan-out planning, route the bulk to subagents and keep summaries in the main thread, not raw payloads.

**Why:** Context overflow degrades reasoning quality, creates compression artifacts, and halts progress.

**Pattern:**
- **Delegate the bulk.** Give a wide search, a long log, or a large file to a subagent through the Agent tool (`subagent_type: "Explore"` when it only reads), and have it return a summary with file paths and line numbers, not the payload.
- **Pass pointers, not content.** A brief names the files to read. It does not paste them.
- **Size phases and cap scope.** Limit files per phase, set turn budgets, account for mechanism costs.

### Opening a PR

Run at the end of every playbook that ships code.

1. **Worktree.** Work from a branch off trunk. For parallel subagents on the same branch, either give each one `isolation: "worktree"` with that branch checked out, or run `git fetch && git reset --hard origin/<branch>` between subagents. If the branch holds unrelated work, save your changes as a patch, start a fresh worktree, and apply the patch there. If a worktree gets tangled, reset it from trunk and redo the smallest change that does the job.
2. **Clean the diff.** Run **no-comments** over the diff, then one subtraction pass per the `laziness-protocol` principle.
3. **Commit, write, and open.** Run **pr**. It owns the commit shape, the title, the body, the stack mechanics, and opening the PR ready.
4. **Babysit.** Opening a PR does not start a babysit. Post the URL and keep building. Finish the phase or stack first. Run a separate babysit pass only when the user asks for one after the whole stack exists. A babysit for each new PR stalls the build and spends checks on commits that later waves restart. Push back when feedback drifts from intent.

A subagent that opens a PR runs steps 2 and 3, posts the URL, and returns to the parent without babysitting, unless it is an Autopilot-full or Autopilot-stack owner. That owner's brief assigns the babysit loop and is the ask `playbooks/babysit.md` waits for. The owner starts the loop after its code-ready report and reports merge-ready. The owner is exempt from the rules here and in `playbooks/babysit.md` that hold babysitting until a whole stack is built.

**Reply:** the PR link in full, its title, and the stack order when there is more than one PR.

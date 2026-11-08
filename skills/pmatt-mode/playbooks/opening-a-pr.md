### Opening a PR

Run at the end of every playbook that ships code.

1. **Worktree.** Work from a branch off trunk. For parallel subagents on the same branch, either give each one `isolation: "worktree"` with that branch checked out, or run `git fetch && git reset --hard origin/<branch>` between subagents. If the branch holds unrelated work, save your changes as a patch, start a fresh worktree, and apply the patch there. If a worktree gets tangled, reset it from trunk and redo the smallest change that does the job.
2. **Clean the diff.** Run **no-comments** over the diff, then one subtraction pass per the `laziness-protocol` principle.
3. **Sync the feature map.** When the repo has a `.feature-map/`, first rebase the code into its final commits, as the **pr** skill's Commits rule says. Synchronize records the checked-out commit, and a later rebase replaces that commit. Then call the Skill tool with `feature-map`, and run its Synchronize mode with the branch tip checked out. Run it without asking the user. Commit the map's changes in their own commit on the same branch. When Synchronize cannot finish, leave its revision open, run `fmap checkpoint`, and commit the map's changes. List each obstacle in the reply as "Map not synchronized: <obstacle>."
4. **Commit, write, and open.** Run **pr**. It owns the commit shape, the title, the body, the stack mechanics, and opening the PR ready.
5. **Babysit.** Opening a PR does not start a babysit. Post the URL and keep building. Finish the phase or stack first. Run a separate babysit pass only when the user asks for one after the whole stack exists. A babysit for each new PR stalls the build and spends checks on commits that later waves restart. Push back when feedback drifts from intent.

A subagent that opens a PR runs steps 2 to 4, posts the URL, and returns to the parent without babysitting, unless it is an Autopilot-full or Autopilot-stack owner. That owner's brief assigns the babysit loop and is the ask `playbooks/babysit.md` waits for. The owner starts the loop after its code-ready report and reports merge-ready. The owner is exempt from the rules here and in `playbooks/babysit.md` that hold babysitting until a whole stack is built.

**Reply:** the PR link in full, its title, and the stack order when there is more than one PR.

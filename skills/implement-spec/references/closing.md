# Closing the build

Tell the user:

- the integration branch, and the tickets merged;
- each blocked ticket with its blocker;
- each finding a fixer left open or disputed;
- each duplicate shape the consolidation left;
- each uncovered pattern from step 2, with its owner and whether that owner covered it;
- each ticket labelled `needs-info` or `ready-for-human`, and each backlog item, that the build left alone;
- each `FAIL` from step 9, with its evidence path;
- each formal check an implementer reported as blocked;
- each Synchronize obstacle, as "Map not synchronized: <obstacle>";
- each **Needs** line from every ticket, as "Not checked here: <claim>. Needs <place>." Needs lines never block a ticket or the PR;
- each change to a live system that the run log records, as "Live system touched: <system>: <what changed>".

When the PR is ready, tell the user that, on request, the `pmatt-mode` babysit playbook gets it to merge-ready and the shipping playbook lands it. Tell them that `/pmatt-stack:maintain-verification-skill` keeps the `verify-<app>` skill and the feature map current, and that `fmap manual` builds the pages a stakeholder reads, under `.feature-map/manual/`.

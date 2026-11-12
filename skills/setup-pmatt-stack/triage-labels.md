# Triage Labels

The skills speak in terms of seven canonical triage roles: two category roles and five state roles. This file maps those roles to the actual label strings used in this repo's issue tracker. On a local tracker, a ticket's `Category:` line holds its category label, and its `Status:` line holds its state label.

| Role | Kind | Label in our tracker | Meaning |
| --- | --- | --- | --- |
| `bug` | category | `bug` | Something is broken |
| `enhancement` | category | `enhancement` | New feature or improvement |
| `needs-triage` | state | `needs-triage` | Maintainer needs to evaluate this issue |
| `needs-info` | state | `needs-info` | Waiting on reporter for more information |
| `ready-for-agent` | state | `ready-for-agent` | Fully specified, ready for an AFK agent |
| `ready-for-human` | state | `ready-for-human` | Requires human implementation |
| `wontfix` | state | `wontfix` | Will not be actioned |

When a skill mentions a role (for example "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

`wayfinder` uses its own labels (`wayfinder:map`, `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`). Never mix them with the triage roles.

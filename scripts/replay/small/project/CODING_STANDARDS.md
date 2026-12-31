# Coding standards

Toolshed lends tools to members of a neighbourhood. It is plain JavaScript on Node, with no packages.

## Rules

- Money is a whole number of cents. Take a share of an amount with `shareOf`, once, at the end of the sum.
- A day is the desk's own calendar day, `deskDay(now)`. Never compare instants to decide a day.
- A function that may not do its work returns `refused(reason)`. It never throws for something a person did.
- Each rule about who may do something stands in `RIGHTS`, and the function that does the work checks it.
- Each change to a loan goes through `change`, which writes one audit line.
- A loan stores the facts of the moment, such as the price that it was made at. A stored loan can be older than a field, so a field that is missing has a meaning.
- A function that answers a member lists each field that the member may read. It never spreads a loan.

## Test plan

- Static: `npm run check`, while you build.
- Near and Affected: `npm test`. Both take a second.
- Full: `npm run all`, once per merge.
- Test at the exported function of `src/`. `docs/behaviours.md` holds one row for each behaviour and names its test file. Widen a row before you add one.

# Coding standards

Toolshed lends tools to members of a neighbourhood. It is plain JavaScript on Node, with no packages. Each folder of `src/` is one part: `loans`, `waiting`, `members`, `letters`, `books`, `tools`, and `reminders`.

## Rules

- Money is a whole number of cents. A day is the desk's own calendar day, `deskDay(now)`.
- A function that may not do its work returns `refused(reason)`, and changes nothing. One situation has one reason word in the whole product.
- Each rule about who may do something stands in `RIGHTS`, and the function that does the work checks it.
- Each change to a loan goes through `saveLoan`, which writes one audit line.
- A function that answers a member lists each field that the member may read. It never spreads a record.
- One function in one file, named after what it does.

## Test plan

- Static: `npm run check`, while you build.
- Near and Affected: `npm test`. Both take a second.
- Full: `npm run all`, once per merge.
- Test at the exported function of a part. `docs/behaviours.md` holds one row for each behaviour and names its test file. Widen a row before you add one.

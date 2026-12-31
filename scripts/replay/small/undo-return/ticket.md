# 08: Undo a return that the desk recorded by mistake

## Summary

The desk sometimes takes back the wrong loan, and today nobody can put that right. A manager undoes such a return, and the loan goes on as before.

## What to build

`undoReturn({ store, now, by, loanId, reason })` in `src/loans/undoReturn.mjs`. The answer holds the loan, like the other loan functions. The product already has a word for each refusal.

## Acceptance criteria

- [ ] A manager undoes a return with a reason. The loan is out again, as if the tool had never come back, with the due day that it had.
- [ ] Nobody but a manager can do it, and a blank reason is refused. The audit keeps who did it, when, and why, as `return-undone`.
- [ ] The undo is refused when the loan cannot go on.
- [ ] The month totals, the bookkeeper's file, and the member's statement no longer hold the return.
- [ ] The member gets a letter of the kind `reopened`, which says that the loan of the tool is open again, and gives the due day.

**Blocked by:** none

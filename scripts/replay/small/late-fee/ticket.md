# 07: Charge for a tool that comes back late

## Summary

Members keep tools too long, and others wait. A member who brings a tool back late pays a late fee, and a manager can waive it for a good reason.

## What to build

A late fee is half of the loan's price per day, for each calendar day after the day the loan was due. It is fixed at the moment the tool comes back. Everything that shows what a loan costs shows the late fee too.

Names that the web pages already use:

- A charge has `hire`, `lateFee`, and `total`, in cents.
- `waiveLateFee({ store, now, by, loanId, reason })` in `src/loans.mjs` answers like `takeBack`. Its refusals are `not-allowed`, `no-such-loan`, `nothing-to-waive`, and `needs-reason`.
- `monthTotals` has `lateFees`. The bookkeeper's file has a column `late_fee` between `hire` and `total`.
- A row of the member's statement has `lateFee` and `waived`. `lateFee` is `null` while the tool is out, as `total` is.

## Acceptance criteria

- [ ] A tool that comes back on the day it is due has no late fee. Each later calendar day costs half of the price per day, and the fee is never more than the loan's deposit.
- [ ] The clerk who asks what a member owes today reads the late fee as it would be if the tool came back now.
- [ ] A manager can waive the late fee of a returned loan with a reason. Nobody else can. The loan then costs its hire only, and the audit keeps who waived it, when, and why.
- [ ] The letter about a returned tool has the line `Late fee: R 0.00` between hire and total, with the amount, and the settings page shows a manager a sample with a late fee above zero.
- [ ] The month totals, the bookkeeper's file and the member's statement include the late fee. The member reads that a fee was waived, and never who waived it or why.
- [ ] A loan that came back before this change keeps its old cost.

**Blocked by:** none

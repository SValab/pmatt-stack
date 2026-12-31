# Behaviours and their tests

| Behaviour | Test file |
|---|---|
| A tool goes out for the days asked for, and not when it is out, retired, or the member has too many | `test/loans.test.mjs` |
| A tool comes back once, and the loan costs its hire and its late fee | `test/loans.test.mjs` |
| A member swaps a tool that does not work | `test/loans.test.mjs` |
| A manager waives a late fee, and corrects the day that a tool came back | `test/books.test.mjs` |
| A closed month never changes | `test/books.test.mjs` |
| The next member in line hears that a tool is back, and loses the offer after three days | `test/waiting.test.mjs` |
| A letter greets the member's main contact, and stops when the member turned it off | `test/letters.test.mjs` |
| A member hears once that a tool is late | `test/letters.test.mjs` |

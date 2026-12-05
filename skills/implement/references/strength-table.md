# Strength table

When your change replaces or rewrites a test, observation, or check, write one. `code-review` checks each row against the old and new files.

| Old assertion (file:line) | New check | As strong? |
|---|---|---|
| <one row for each assertion the old version made> | <the check that replaces it> | <yes, or why the assertion could not be kept> |

Under the table, show the failing-first run of each new check: what you broke to make the check fail, and the failure the check reported.

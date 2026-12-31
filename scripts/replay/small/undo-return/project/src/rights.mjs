const RIGHTS = {
  clerk: ["lend", "take-back", "extend", "swap", "read-loans"],
  manager: ["lend", "take-back", "extend", "swap", "read-loans", "waive-late-fee", "correct-return", "read-books", "close-month", "retire-tool"],
  bookkeeper: ["read-books", "close-month"],
};

export const may = (person, right) => (RIGHTS[person.role] ?? []).includes(right);

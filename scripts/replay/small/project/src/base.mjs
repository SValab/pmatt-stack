export const formatRand = (cents) => `R ${(cents / 100).toFixed(2)}`;

export const shareOf = (cents, percent) => Math.round((cents * percent) / 100);

const DESK_OFFSET_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const deskDay = (instant) => new Date(instant.getTime() + DESK_OFFSET_MS).toISOString().slice(0, 10);

export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export const addDays = (day, count) => new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);

const RIGHTS = {
  clerk: ["lend", "take-back", "read-loans"],
  manager: ["lend", "take-back", "read-loans", "read-totals"],
  bookkeeper: ["read-totals"],
  member: [],
};

export const may = (person, right) => RIGHTS[person.role].includes(right);

export const refused = (reason) => ({ kind: "refused", reason });
export const done = (value) => ({ kind: "done", value });

export const newStore = ({ tools = [], people = [], loans = [] } = {}) => ({
  tools: new Map(tools.map((tool) => [tool.id, tool])),
  people: new Map(people.map((person) => [person.id, person])),
  loans: new Map(loans.map((loan) => [loan.id, loan])),
  audit: [],
});

export const change = ({ store, now, by, what, before, after }) => {
  store.loans.set(after.id, after);
  store.audit.push({ at: now.toISOString(), by: by.id, what, loanId: after.id, before, after });
};

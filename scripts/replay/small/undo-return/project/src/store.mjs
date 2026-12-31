const byId = (records = []) => new Map(records.map((record) => [record.id, record]));

export const newStore = ({ tools, members, contacts = [] } = {}) => ({
  tools: byId(tools),
  members: byId(members),
  contacts,
  loans: new Map(),
  lines: new Map(),
  takings: new Map(),
  closedMonths: new Set(),
  outbox: [],
  audit: [],
});

export const saveLoan = ({ store, now, by, what, reason = null, before, after }) => {
  store.loans.set(after.id, after);
  store.audit.push({ at: now.toISOString(), by: by.id, what, reason, loanId: after.id, before, after });
};

export const openLoanOf = (store, toolId) => [...store.loans.values()].find((loan) => loan.toolId === toolId && !loan.returnedOn);

const MOST_LOANS = 3;

export const hasTooMany = ({ openLoans }) => openLoans >= MOST_LOANS;

export const countLoan = (store, memberId, change) => {
  const member = store.members.get(memberId);
  store.members.set(memberId, { ...member, openLoans: member.openLoans + change });
};

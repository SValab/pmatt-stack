export const statement = ({ store, memberId }) =>
  [...store.loans.values()]
    .filter((loan) => loan.memberId === memberId)
    .map((loan) => ({
      loanId: loan.id,
      tool: store.tools.get(loan.toolId).name,
      dueOn: loan.dueOn,
      returnedOn: loan.returnedOn,
      hire: loan.charge?.hire ?? null,
      lateFee: loan.charge?.lateFee ?? null,
    }));

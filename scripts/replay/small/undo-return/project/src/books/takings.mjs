import { monthOf } from "../days.mjs";

const NONE = { loans: 0, hire: 0, lateFees: 0 };

export const takingsOf = (store, month) => store.takings.get(month) ?? NONE;

export const addTakings = ({ store, day, loans = 1, hire, lateFee }) => {
  const sofar = takingsOf(store, monthOf(day));
  store.takings.set(monthOf(day), { loans: sofar.loans + loans, hire: sofar.hire + hire, lateFees: sofar.lateFees + lateFee });
};

export const removeTakings = ({ store, day, hire, lateFee }) => addTakings({ store, day, loans: -1, hire: -hire, lateFee: -lateFee });

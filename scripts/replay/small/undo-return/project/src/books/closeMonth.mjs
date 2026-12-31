import { done, refused } from "../answers.mjs";
import { deskDay, monthOf } from "../days.mjs";
import { may } from "../rights.mjs";

export const isClosed = (store, day) => store.closedMonths.has(monthOf(day));

export const closeMonth = ({ store, now, by, month }) => {
  if (!may(by, "close-month")) return refused("not-allowed");
  if (month >= monthOf(deskDay(now))) return refused("month-not-over");
  store.closedMonths.add(month);
  return done(month);
};

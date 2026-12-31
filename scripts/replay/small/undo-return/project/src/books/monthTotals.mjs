import { done, refused } from "../answers.mjs";
import { may } from "../rights.mjs";
import { takingsOf } from "./takings.mjs";

export const monthTotals = ({ store, by, month }) => {
  if (!may(by, "read-books")) return refused("not-allowed");
  const { loans, hire, lateFees } = takingsOf(store, month);
  return done({ loans, hire, lateFees, total: hire + lateFees });
};

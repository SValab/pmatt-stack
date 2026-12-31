import { done, refused } from "../answers.mjs";
import { openLoanOf } from "../store.mjs";

export const joinLine = ({ store, memberId, toolId }) => {
  if (!openLoanOf(store, toolId)) return refused("not-out");
  const line = store.lines.get(toolId) ?? [];
  if (line.some((place) => place.memberId === memberId)) return refused("already-in-line");
  store.lines.set(toolId, [...line, { memberId, offeredOn: null }]);
  return done(line.length + 1);
};

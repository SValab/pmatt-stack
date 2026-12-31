import { done, refused } from "../answers.mjs";
import { deskDay } from "../days.mjs";
import { may } from "../rights.mjs";
import { openLoanOf } from "../store.mjs";

export const retire = ({ store, now, by, toolId }) => {
  if (!may(by, "retire-tool")) return refused("not-allowed");
  const tool = store.tools.get(toolId);
  if (!tool) return refused("no-such-tool");
  if (openLoanOf(store, toolId)) return refused("already-lent");
  store.tools.set(toolId, { ...tool, retiredOn: deskDay(now) });
  store.lines.delete(toolId);
  return done(store.tools.get(toolId));
};

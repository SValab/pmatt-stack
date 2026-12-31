import { daysBetween, deskDay } from "../days.mjs";
import { offerToNext } from "./offerToNext.mjs";

const DAYS_TO_ANSWER = 3;

export const expireOffers = ({ store, now }) => {
  for (const [toolId, [first, ...others]] of store.lines) {
    if (!first?.offeredOn || daysBetween(first.offeredOn, deskDay(now)) < DAYS_TO_ANSWER) continue;
    store.lines.set(toolId, others);
    offerToNext({ store, now, toolId });
  }
};

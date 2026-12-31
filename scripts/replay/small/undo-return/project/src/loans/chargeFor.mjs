import { daysBetween } from "../days.mjs";
import { shareOf } from "../money.mjs";

export const chargeFor = ({ pricePerDay, deposit, lentOn, dueOn }, returnedOn) => {
  const hire = pricePerDay * Math.max(1, daysBetween(lentOn, returnedOn));
  const lateFee = Math.min(deposit, shareOf(pricePerDay * Math.max(0, daysBetween(dueOn, returnedOn)), 50));
  return { hire, lateFee };
};

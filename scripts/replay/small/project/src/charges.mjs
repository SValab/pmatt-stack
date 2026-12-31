import { daysBetween } from "./base.mjs";

export const chargeFor = ({ pricePerDay, lentOn, returnedOn }) => {
  const hire = pricePerDay * Math.max(1, daysBetween(lentOn, returnedOn));
  return { hire, total: hire };
};

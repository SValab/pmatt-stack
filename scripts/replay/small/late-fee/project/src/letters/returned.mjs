import { formatRand } from "../base.mjs";

export const returnedLetter = ({ memberName, toolName, returnedOn, charge }) =>
  [
    `Dear ${memberName},`,
    `Thank you for bringing back the ${toolName} on ${returnedOn}.`,
    `Hire: ${formatRand(charge.hire)}`,
    `Total: ${formatRand(charge.total)}`,
  ].join("\n");

import { formatRand } from "../../money.mjs";

export const returnedLetter = ({ name, tool, charge }) =>
  [`Dear ${name},`, `Thank you for bringing back the ${tool}.`, `Hire: ${formatRand(charge.hire)}`, `Late fee: ${formatRand(charge.lateFee)}`].join("\n");

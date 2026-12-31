import { lateLetter } from "./texts/late.mjs";
import { offerLetter } from "./texts/offer.mjs";
import { returnedLetter } from "./texts/returned.mjs";

const name = "Sample Member";
const tool = "ladder";

export const LETTERS = [
  { kind: "returned", title: "A tool came back", sample: returnedLetter({ name, tool, charge: { hire: 12000, lateFee: 3000 } }) },
  { kind: "offer", title: "A tool is ready for you", sample: offerLetter({ name, tool }) },
  { kind: "late", title: "A tool is late", sample: lateLetter({ name, tool, dueOn: "2027-03-01" }) },
];

import { LETTERS } from "../letters/letters.mjs";

export const wantsLetter = ({ stopped = [] }, kind) => !stopped.includes(kind);

export const wishesPage = (member) => LETTERS.map(({ kind, title }) => ({ kind, title, wanted: wantsLetter(member, kind) }));

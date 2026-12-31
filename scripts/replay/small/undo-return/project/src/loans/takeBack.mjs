import { done, refused } from "../answers.mjs";
import { addTakings } from "../books/takings.mjs";
import { deskDay } from "../days.mjs";
import { returnedLetter } from "../letters/texts/returned.mjs";
import { sendLetter } from "../letters/sendLetter.mjs";
import { mainContact } from "../members/contacts.mjs";
import { countLoan } from "../members/limits.mjs";
import { wantsLetter } from "../members/wishes.mjs";
import { may } from "../rights.mjs";
import { saveLoan } from "../store.mjs";
import { offerToNext } from "../waiting/offerToNext.mjs";
import { chargeFor } from "./chargeFor.mjs";

export const takeBack = ({ store, now, by, loanId, condition = "good" }) => {
  if (!may(by, "take-back")) return refused("not-allowed");
  const before = store.loans.get(loanId);
  if (!before) return refused("no-such-loan");
  if (before.returnedOn) return refused("already-back");
  const returnedOn = deskDay(now);
  const charge = chargeFor(before, returnedOn);
  const after = { ...before, returnedOn, charge, condition };
  saveLoan({ store, now, by, what: "taken-back", before, after });
  addTakings({ store, day: returnedOn, ...charge });
  countLoan(store, before.memberId, -1);
  const member = store.members.get(before.memberId);
  if (wantsLetter(member, "returned")) {
    const contact = mainContact(store, member.id);
    sendLetter({ store, now, kind: "returned", to: contact, text: returnedLetter({ name: contact.name, tool: store.tools.get(before.toolId).name, charge }) });
  }
  offerToNext({ store, now, toolId: before.toolId });
  return done(after);
};

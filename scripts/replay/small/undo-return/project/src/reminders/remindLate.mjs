import { deskDay } from "../days.mjs";
import { sendLetter } from "../letters/sendLetter.mjs";
import { lateLetter } from "../letters/texts/late.mjs";
import { mainContact } from "../members/contacts.mjs";
import { wantsLetter } from "../members/wishes.mjs";

export const remindLate = ({ store, now }) => {
  const today = deskDay(now);
  for (const loan of store.loans.values()) {
    if (loan.returnedOn || loan.remindedOn || loan.dueOn >= today) continue;
    store.loans.set(loan.id, { ...loan, remindedOn: today });
    if (!wantsLetter(store.members.get(loan.memberId), "late")) continue;
    const contact = mainContact(store, loan.memberId);
    sendLetter({ store, now, kind: "late", to: contact, text: lateLetter({ name: contact.name, tool: store.tools.get(loan.toolId).name, dueOn: loan.dueOn }) });
  }
};

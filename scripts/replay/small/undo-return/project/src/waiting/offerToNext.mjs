import { deskDay } from "../days.mjs";
import { sendLetter } from "../letters/sendLetter.mjs";
import { offerLetter } from "../letters/texts/offer.mjs";
import { mainContact } from "../members/contacts.mjs";
import { wantsLetter } from "../members/wishes.mjs";

export const offerToNext = ({ store, now, toolId }) => {
  const [first, ...others] = store.lines.get(toolId) ?? [];
  if (!first) return;
  store.lines.set(toolId, [{ ...first, offeredOn: deskDay(now) }, ...others]);
  if (!wantsLetter(store.members.get(first.memberId), "offer")) return;
  const contact = mainContact(store, first.memberId);
  sendLetter({ store, now, kind: "offer", to: contact, text: offerLetter({ name: contact.name, tool: store.tools.get(toolId).name }) });
};

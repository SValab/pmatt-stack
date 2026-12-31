export const contactsOf = (store, memberId) => store.contacts.filter((contact) => contact.memberId === memberId);

export const contactByEmail = (store, email) => store.contacts.find((contact) => contact.email === email);

export const mainContact = (store, memberId) => {
  const contacts = contactsOf(store, memberId);
  return contacts.find(({ isMain }) => isMain) ?? contacts[0];
};

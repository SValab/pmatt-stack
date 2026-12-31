export const sendLetter = ({ store, now, kind, to, text }) => {
  store.outbox.push({ at: now.toISOString(), kind, email: to.email, text });
};

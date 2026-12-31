export const formatRand = (cents) => `R ${(cents / 100).toFixed(2)}`;
export const shareOf = (cents, percent) => Math.round((cents * percent) / 100);

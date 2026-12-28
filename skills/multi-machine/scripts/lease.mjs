export const timesFor = (leaseMs) => ({ heartbeatMs: leaseMs / 30, silentMs: leaseMs * 0.15, giveUpMs: leaseMs * 0.8 });

// The lead's lease on a command: the machine ends the command when it has heard nothing from the lead for that long.
// The lead gives up before the lease ends, so it never waits for a command that the machine has ended.
export const timesFor = (leaseMs) => ({ heartbeatMs: leaseMs / 30, silentMs: leaseMs * 0.15, giveUpMs: leaseMs * 0.8 });

const assign = (machines, jobs) => {
  const pool = machines.map((machine) => ({ ...machine, running: [...machine.running] }));
  const placed = new Map();
  for (const job of jobs.toSorted((a, b) => Boolean(b.needs) - Boolean(a.needs))) {
    const open = pool.filter(({ maxJobs, slots, running }) =>
      running.length < maxJobs && (!job.needs || running.filter(({ needs }) => needs === job.needs).length < (slots[job.needs] ?? 0)));
    if (open.length === 0) return undefined;
    const machine = open.reduce((least, next) => (next.running.length < least.running.length ? next : least));
    machine.running.push(job);
    placed.set(job, machine.name);
  }
  return placed;
};

export const spread = (machines, jobs) => {
  const chosen = [];
  for (const job of jobs) if (assign(machines, [...chosen, job])) chosen.push(job);
  const placed = assign(machines, chosen);
  return jobs.map((job) => ({ job: job.name, machine: placed.get(job) }));
};

import childProcess from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';

const log = process.env.SPAWN_TRACE;
if (!log) throw new Error('set SPAWN_TRACE to the file the trace writes');

const write = (kind, file, args, ms) =>
  appendFileSync(log, `${process.pid}\t${kind}\t${Math.round(ms)}\t${file} ${args.join(' ').slice(0, 160)}\n`);
const argsOf = (args) => (Array.isArray(args) ? args : []);

for (const name of ['execFileSync', 'spawnSync', 'execSync']) {
  const original = childProcess[name];
  childProcess[name] = function (file, args, ...rest) {
    const start = performance.now();
    try {
      return original.call(this, file, args, ...rest);
    } finally {
      write(name, file, argsOf(args), performance.now() - start);
    }
  };
}

for (const name of ['spawn', 'execFile']) {
  const original = childProcess[name];
  const traced = function (file, args, ...rest) {
    const start = performance.now();
    const child = original.call(this, file, args, ...rest);
    child.on('close', () => write(name, file, argsOf(args), performance.now() - start));
    return child;
  };
  const promised = original[promisify.custom];
  if (promised) {
    traced[promisify.custom] = (file, args, ...rest) => {
      const start = performance.now();
      const running = promised(file, args, ...rest);
      const timed = running.finally(() => write(`${name} promisified`, file, argsOf(args), performance.now() - start));
      timed.child = running.child;
      return timed;
    };
  }
  childProcess[name] = traced;
}

syncBuiltinESMExports();

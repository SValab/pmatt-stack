import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { timesFor } from "./lease.mjs";

export const follow = async ({ machine, commandFrom, leaseMs, retryMs, show = (output) => process.stdout.write(output) }) => {
  const { heartbeatMs, silentMs, giveUpMs } = timesFor(leaseMs);
  let received = 0;
  let lastAnswer = Date.now();
  let ended;

  const take = (line) => {
    let frame;
    try {
      frame = JSON.parse(line);
    } catch {
      return;
    }
    lastAnswer = Date.now();
    if (frame.output) {
      const output = Buffer.from(frame.output, "base64");
      received += output.length;
      show(output);
    }
    ended ??= frame.ended;
  };

  const connect = () => {
    const [program, ...args] = commandFrom(received);
    const child = spawn(program, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let [line, error] = ["", ""];
    child.stdin.on("error", () => {});
    child.stderr.setEncoding("utf8").on("data", (text) => { error = (error + text).slice(-500); });
    child.stdout.setEncoding("utf8").on("data", (text) => {
      const lines = (line + text).split("\n");
      line = lines.pop();
      for (const whole of lines) if (!ended) take(whole);
      if (ended) child.stdin.end("done\n");
    });
    const connectedAt = Date.now();
    const heartbeat = setInterval(() => {
      if (!ended) child.stdin.write("\n");
      if (Date.now() - Math.max(lastAnswer, connectedAt) > silentMs) child.kill();
    }, heartbeatMs);
    return new Promise((resolve) => {
      const done = (reason) => {
        clearInterval(heartbeat);
        child.stdout.destroy();
        child.stderr.destroy();
        resolve(reason);
      };
      child.on("error", ({ message }) => done(message));
      child.on("exit", () => done(error.trim()));
    });
  };

  for (;;) {
    const error = await connect();
    if (ended) return ended;
    const away = Date.now() - lastAnswer;
    if (away > giveUpMs) return { failed: `no answer from ${machine} for ${Math.round(away / 1000)} s${error && ` (${error})`}. ${machine} ends the command itself` };
    console.error(`exec: lost the connection to ${machine}, and the command goes on there. Trying again${error && `: ${error}`}`);
    await sleep(retryMs);
  }
};

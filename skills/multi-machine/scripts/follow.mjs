import { spawn } from "node:child_process";

export const follow = async (commandFrom) => {
  let received = 0;
  let ended;
  const [program, ...args] = commandFrom(received);
  const child = spawn(program, args, { stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
  let rest = "";
  child.stdout.setEncoding("utf8").on("data", (text) => {
    const lines = (rest + text).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      const frame = JSON.parse(line);
      if (frame.output) {
        const output = Buffer.from(frame.output, "base64");
        received += output.length;
        process.stdout.write(output);
      }
      if (frame.ended) {
        ended = frame.ended;
        child.stdin.end("done\n");
      }
    }
  });
  await new Promise((resolve) => child.on("close", resolve));
  return ended;
};

// A preload that reports each outgoing TCP connection that opened and then got no answer.
// Usage: CONNECTION_LOG=<file> NODE_OPTIONS="--import file:///<absolute path>/connection-log.mjs" <test command>
// Each line: process id, milliseconds from open to first answer or "no answer", address.
import { subscribe } from "node:diagnostics_channel"
import { appendFileSync } from "node:fs"

const log = process.env.CONNECTION_LOG
if (!log) throw new Error("set CONNECTION_LOG to the file the log goes to")

const slowMillis = 1000

subscribe("net.client.socket", ({ socket }) => {
  let opened
  let address
  let answered = false
  const report = (result) => appendFileSync(log, `${process.pid}\t${result}\t${address}\n`)
  const push = socket.push
  socket.push = function (chunk, ...rest) {
    if (!answered && chunk !== null && opened !== undefined) {
      answered = true
      const millis = Math.round(performance.now() - opened)
      if (millis >= slowMillis) report(millis)
    }
    return push.call(this, chunk, ...rest)
  }
  socket.once("connect", () => {
    opened = performance.now()
    address = `${socket.remoteAddress}:${socket.remotePort}`
  })
  socket.once("close", () => {
    if (opened !== undefined && !answered && performance.now() - opened >= slowMillis) report("no answer")
  })
})

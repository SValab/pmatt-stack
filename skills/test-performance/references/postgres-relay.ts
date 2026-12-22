// Start it in the test runner's global setup with the container's address, hand its own address to the tests, and stop it in
// the teardown.
import { connect, createServer, type Socket } from "node:net"
import { isMainThread, parentPort, Worker } from "node:worker_threads"

interface Address {
  readonly host: string
  readonly port: number
}

type Chunk = Buffer | string

const unansweredAfterMillis = 1000

const passOn = ({ from, to }: { readonly from: Socket; readonly to: Socket }) => {
  // Docker Desktop's port forwarding holds a small packet back for about 40 ms until the one before it is acknowledged,
  // and pg-copy-streams 7.0.0 sends each COPY as three packets, so what arrives together leaves as one.
  from.on("data", (chunk) => {
    if (to.writableCorked === 0) {
      to.cork()
      setImmediate(() => {
        to.uncork()
      })
    }
    if (!to.write(chunk)) from.pause()
  })
  to.on("drain", () => from.resume())
  from.resume()
  // Windows holds the port of a connection closed the usual way for two minutes, and a run opens enough to use them up.
  // A reset frees the port at once.
  from.on("end", () => {
    from.resetAndDestroy()
  })
  from.on("error", () => from.destroy())
  from.on("close", () => {
    to.resetAndDestroy()
  })
}

// With many connections opening, Docker Desktop 4.97 on Windows accepts one now and then and never answers it.
const relayFrom = ({ client, server, greeting }: { client: Socket; server: Address; greeting: Chunk }) => {
  const socket = connect(server).setNoDelay(true)
  const unanswered = setTimeout(() => {
    socket.removeAllListeners("close").resetAndDestroy()
    if (client.destroyed) return
    console.warn("The test Postgres did not answer a new connection within a second, so the relay dialled again.")
    relayFrom({ client, server, greeting })
  }, unansweredAfterMillis)
  socket.on("error", () => socket.destroy())
  // Postgres closes a request to cancel a query without an answer.
  socket.once("close", () => {
    clearTimeout(unanswered)
    client.destroy()
  })
  socket.once("data", (answer) => {
    clearTimeout(unanswered)
    client.write(answer)
    passOn({ from: client, to: socket })
    passOn({ from: socket, to: client })
    if (client.destroyed) socket.resetAndDestroy()
  })
  socket.write(greeting)
}

const relayTo = (server: Address) =>
  createServer({ noDelay: true }, (client) => {
    client.on("error", () => client.destroy())
    client.once("data", (greeting) => {
      client.pause()
      relayFrom({ client, server, greeting })
    })
  })

// The relay has its own thread, because Vitest keeps its main one busy for seconds at a time.
export const startPostgresRelay = async ({ host, port }: Address) => {
  const thread = new Worker(new URL(import.meta.url), { argv: [host, String(port)] })
  const relayPort = await new Promise<number>((resolve, reject) => {
    thread.once("error", reject)
    thread.once("message", (listeningOn: number) => {
      resolve(listeningOn)
    })
  })
  return { host: "127.0.0.1", port: relayPort, stop: () => thread.terminate() }
}

if (!isMainThread) {
  const [, , host = "", port] = process.argv
  const relay = relayTo({ host, port: Number(port) })
  relay.listen(0, "127.0.0.1", () => {
    const address = relay.address()
    if (address !== null && typeof address !== "string") parentPort?.postMessage(address.port)
  })
}

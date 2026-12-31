# Databases, containers and queues

## Do shared work once

- **One server per run.** Start the container in the runner's global setup. Give each test its own database, copied from a template database that already holds the migrated schema. In Postgres that is `CREATE DATABASE x TEMPLATE y`, and no connection may be open to the template while it is copied.
- **Prepared data in the template too.** When every test in a file loads the same rows, load them once into a template of that file's own and copy that.
- **Count the round trips before you share setup.** When a test waits while the CPU is idle, multiply its number of queries by the time of one `SELECT 1` from the test process. On Windows, a query through Docker Desktop took 0.7 to 1.5 ms, and 0.2 ms from a container on the same Docker network. When the round trips cost most, run the tests in a Linux container beside the database.
- **Data directory in memory.** Test data needs no disk. For Postgres 18 with Testcontainers, use `.withTmpFs({ "/var/lib/postgresql": "rw" })`. Older Postgres images keep data in `/var/lib/postgresql/data`.
- **One query in place of many.** When a helper reads every table, such as a search for leaked secrets, join its reads with `UNION ALL` on one connection.

When shared setup starts to run as a stronger database role than before, find a remaining test that proves the application's own role can still do that work.

## Connections that hang

A test that sits for its whole time limit, more often with more workers, may be waiting for a connection that never gets an answer. The symptom looks like load, but the cause is the connection.

- **How to tell.** Load [connection-log.mjs](../scripts/connection-log.mjs) into the test processes, as its first lines say. It logs each connection that opened and got no answer within a second. A few such lines, while other connections open and answer, are this fault.
- **When the log stays empty**, look at the server while a test hangs. In Postgres, `pg_stat_activity` shows sessions that wait for a lock, and the count of sessions against `max_connections`. A test that waits for a free connection in its own pool shows up in neither place, so check the pool's size and what holds its connections.
- **Seen on** Docker Desktop 4.97 for Windows. Now and then its port forwarding accepts a connection and never passes on the answer. Longer timeouts only make the hang longer.
- **Fix.** Put a small TCP relay between the tests and the container. The relay dials again when the first message gets no answer within a second, and logs a line each time it does. [postgres-relay.ts](postgres-relay.ts) is a working one for Postgres. It starts a worker thread from its own `.ts` file, which Node 22.18 and later can do. For an older Node, compile it first.

The relay also has to handle three more problems:

1. **It needs its own thread.** The runner's main thread is busy for seconds at a time, and a relay on it stalls every test.
2. **Small packets wait about 40 ms** in Docker Desktop's forwarding. A Postgres `COPY` sends three of them. Joining the packets that arrive together cut loading one record from 155 ms to 80 ms.
3. **Windows runs out of ports.** A closed connection holds its port for two minutes, and there are about 16,000. The symptom is `EADDRINUSE` on connect. Close with a reset (`resetAndDestroy` in Node), which frees the port at once.

A cancel request gets no answer from Postgres by design. A relay that dials those again never stops.

## Hosts and ports

- Use `127.0.0.1`, never `localhost`. Node may resolve `localhost` to `::1`, where another program can hold the port.
- Let Docker pick the host port.
- Wait for a log line or an answer, not for a health check. Many health checks at once load the Docker machine.

## Job queues

- A queue library polls, often every 500 ms, and a test that waits for a job waits for the poll. Look for a way to wake the worker from the test layer.
- A library with its own cron starts a new schedule at the next whole minute. Backdate the "last sent" row, so the first job is due now. That took one test from up to a minute to 5 s.
- Shorten a test's real intervals, such as a retry delay or a gap between starts, then check that the test still fails on its break. Stay well above the poll interval that the test must tell apart.

## Tests that mostly wait

When each test in a file has its own database and waits on a server or a queue, run the tests of that file side by side. See "Side by side inside a file" in [runner.md](runner.md). First check that each shared helper service can answer several tests at once. One test mail server mixed up messages when two requests read at once, so its test client now lets one reader in at a time.

import { createServer, request as ask, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { connect } from "node:net";

/** What the stand-in says of Novogent's own update; the release channel is never asked. */
const NEXT = "99.0.0";
const HOUR = 3_600_000;
/** The test server restarts in under a second; a real installation takes longer, and the page shows it. */
const INSTALLING_MS = 8_000;

export interface Gate {
  readonly url: string;
  /** Lets the address reach `server`, whose update has not run yet; `restart` restarts it. */
  open(server: string, restart: () => Promise<void>): void;
  /** Closes the address as when a person leaves their home network. */
  shut(): void;
  close(): void;
}

/**
 * A second address of the run's server, as a home address stands beside the one outside; the server
 * is told of it at its start. It hands everything on as it came, the live socket too, but answers for
 * Novogent's updates itself: the test server is no installation and installs nothing. An install
 * there restarts the real server.
 */
export async function closedGate(): Promise<Gate> {
  let way: { server: string; restart: () => Promise<void> } | undefined;
  const sockets = new Set<Socket>();
  let stage: "waiting" | "running" | "done" = "waiting";
  const state = () => ({
    setUp: true,
    way: "here",
    version: stage === "done" ? NEXT : "0.0.7",
    automatic: true,
    checkedAt: Date.now() - HOUR,
    problem: null,
    quiet: null,
    waiting:
      stage === "waiting"
        ? {
            version: NEXT,
            urgency: "security",
            notes: { en: "Fixes a problem.", tr: "Bir sorunu giderir." },
            minHermes: "1.0.0",
            hold: null,
            from: Date.now() + HOUR,
            latest: Date.now() + 72 * HOUR,
            postponed: false,
            postponeTo: Date.now() + 25 * HOUR,
            canInstall: true,
          }
        : null,
    running: stage === "running" ? { version: NEXT, stage: "installing" } : null,
    last: stage === "done" ? { version: NEXT, at: Date.now(), problem: null } : null,
  });
  let own = "";
  /** The phone may not go to the server's other address, which knows nothing of the update. */
  const tellOnly = async (request: IncomingMessage, response: ServerResponse) => {
    request.resume();
    if (!way) return;
    const headers = Object.entries(request.headers).flatMap(([name, value]): [string, string][] =>
      typeof value === "string" && !["host", "connection", "content-length"].includes(name)
        ? [[name, value]]
        : [],
    );
    const answer = await fetch(`${way.server}${request.url}`, { method: request.method, headers });
    const body = (await answer.json()) as Record<string, unknown>;
    response
      .writeHead(answer.status, { "content-type": "application/json" })
      .end(JSON.stringify(answer.ok ? { ...body, addresses: [own] } : body));
  };
  const listener = createServer((request, response) => {
    if (!way) return void response.destroy();
    const { hostname, port } = new URL(way.server);
    const { pathname } = new URL(request.url ?? "/", way.server);
    if (pathname === "/rpc/updates/state" || pathname === "/rpc/updates/install") {
      request.resume();
      if (pathname.endsWith("install") && stage === "waiting") {
        stage = "running";
        const installed = new Promise((wake) => setTimeout(wake, INSTALLING_MS));
        void Promise.all([way.restart(), installed]).then(() => (stage = "done"));
      }
      response
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ json: state() }));
      return;
    }
    if (pathname === "/api/auth/phone/addresses" && stage !== "done") {
      void tellOnly(request, response);
      return;
    }
    const { method, headers, url } = request;
    const onward = ask({ hostname, port, method, headers, path: url }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    });
    onward.on("error", () => response.destroy());
    response.on("close", () => onward.destroy());
    request.pipe(onward);
  });
  listener.on("upgrade", (request: IncomingMessage, socket: Socket, head: Buffer) => {
    if (!way) return void socket.destroy();
    const { hostname, port } = new URL(way.server);
    const onward = connect(Number(port), hostname, () => {
      const lines = [`${request.method} ${request.url} HTTP/1.1`];
      for (let at = 0; at < request.rawHeaders.length; at += 2)
        lines.push(`${request.rawHeaders[at]}: ${request.rawHeaders[at + 1]}`);
      onward.write(`${lines.join("\r\n")}\r\n\r\n`);
      onward.write(head);
      onward.pipe(socket).pipe(onward);
    });
    onward.on("error", () => socket.destroy());
    socket.on("error", () => onward.destroy());
    socket.on("close", () => onward.destroy());
  });
  listener.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((listening) => listener.listen(0, "127.0.0.1", listening));
  const shut = () => {
    way = undefined;
    for (const socket of sockets) socket.destroy();
  };
  own = `http://localhost:${(listener.address() as AddressInfo).port}`;
  return {
    url: own,
    open(server, restart) {
      stage = "waiting";
      way = { server, restart };
    },
    shut,
    close() {
      shut();
      listener.close();
    },
  };
}

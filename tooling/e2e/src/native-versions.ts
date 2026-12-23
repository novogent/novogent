import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const STATUS = "/rpc/access/status";
const CODE = "/phone/code";

export interface OtherVersion {
  readonly url: string;
  /** What the app asked besides the versions, which it must not when they do not fit. */
  readonly strays: string[];
  close(): void;
}

/** A server that answers `access.status` as `server` does, with the versions of `change` instead. */
export async function otherVersion(
  server: string,
  change: { version?: string; oldestApp?: string },
  /** Whether the app may look for its update there, which finds none for its native part. */
  hasCode = false,
): Promise<OtherVersion> {
  const strays: string[] = [];
  const listener = createServer((request, response) => {
    void (async () => {
      const { pathname } = new URL(request.url ?? "/", server);
      if (hasCode && pathname === CODE) {
        response.writeHead(204, { "expo-protocol-version": "1" }).end();
        return;
      }
      if (pathname !== STATUS) {
        strays.push(pathname);
        response.writeHead(500).end();
        return;
      }
      const real = await fetch(`${server}${STATUS}`, { method: "POST" });
      const { json } = (await real.json()) as { json: Record<string, unknown> };
      const { version: _version, oldestApp: _oldestApp, ...rest } = json;
      response
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ json: { ...rest, ...change } }));
    })().catch(() => response.writeHead(502).end());
  });
  await new Promise<void>((listening) => listener.listen(0, "127.0.0.1", listening));
  return {
    url: `http://localhost:${(listener.address() as AddressInfo).port}`,
    strays,
    close: () => void listener.close(),
  };
}

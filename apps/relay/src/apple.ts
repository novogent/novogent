import { createPrivateKey, createSign, type KeyObject } from "node:crypto";
import { type ClientHttp2Session, connect, constants } from "node:http2";

import type { Phone } from "./address.ts";

// Apple's push service (APNs): HTTP/2 only, one connection for many notes, and a token signed with
// the publisher's key that Apple wants renewed between every 20 and every 60 minutes.

const HOSTS: Record<Phone["environment"], string> = {
  development: "https://api.sandbox.push.apple.com",
  production: "https://api.push.apple.com",
};
const TOKEN_MS = 40 * 60_000;
const TIMEOUT_MS = 10_000;
/** A connection unused this long is asked for a sign of life first; both waits fit the 15 s a server waits. */
const IDLE_MS = 30_000;
const PING_MS = 2_000;

export interface AppleKey {
  /** The `.p8` file's text. */
  key: string;
  keyId: string;
  teamId: string;
  /** The app's bundle id. */
  topic: string;
}

export interface AppleNote {
  phone: Phone;
  payload: string;
  /** When Apple stops trying, in seconds since 1970; 0 tries once. */
  expires: number;
  urgent: boolean;
}

/** Apple's answer; status 0 is no answer at all. */
export interface AppleAnswer {
  status: number;
  reason?: string;
}

export class Apple {
  private readonly key: KeyObject;
  private readonly sessions = new Map<string, ClientHttp2Session>();
  /** When each connection last answered. */
  private readonly heardAt = new WeakMap<ClientHttp2Session, number>();
  private token: { text: string; madeAt: number } | null = null;

  constructor(
    private readonly options: AppleKey,
    private readonly hosts = HOSTS,
    private readonly idleMs = IDLE_MS,
  ) {
    this.key = createPrivateKey(options.key);
  }

  private bearer(now = Date.now()): string {
    if (this.token && now - this.token.madeAt < TOKEN_MS) return this.token.text;
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const { keyId, teamId } = this.options;
    const unsigned = `${part({ alg: "ES256", kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now / 1000) })}`;
    const signature = createSign("SHA256")
      .update(unsigned)
      .sign({ key: this.key, dsaEncoding: "ieee-p1363" });
    this.token = { text: `${unsigned}.${signature.toString("base64url")}`, madeAt: now };
    return this.token.text;
  }

  /** Whether a connection still reaches Apple: a network drops an unused one without telling either end. */
  private alive(session: ClientHttp2Session): Promise<boolean> {
    if (Date.now() - (this.heardAt.get(session) ?? 0) < this.idleMs) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), PING_MS);
      const answer = (alive: boolean) => {
        clearTimeout(timer);
        resolve(alive);
      };
      try {
        if (!session.ping((error) => answer(!error))) answer(false);
      } catch {
        answer(false);
      }
    });
  }

  private async session(host: string): Promise<ClientHttp2Session> {
    const open = this.sessions.get(host);
    if (open && !open.closed && !open.destroyed) {
      if (await this.alive(open)) return open;
      open.destroy();
      // Another note may have connected again meanwhile.
      const newer = this.sessions.get(host);
      if (newer && newer !== open) return newer;
    }
    const session = connect(host);
    this.heardAt.set(session, Date.now());
    this.sessions.set(host, session);
    const drop = () => {
      if (this.sessions.get(host) === session) this.sessions.delete(host);
    };
    // The note under way hears of the failure itself; without a listener it would end the process.
    session.on("error", drop);
    session.on("goaway", drop);
    session.on("close", drop);
    session.unref();
    return session;
  }

  async send({ phone, payload, expires, urgent }: AppleNote): Promise<AppleAnswer> {
    const host = this.hosts[phone.environment];
    const session = await this.session(host);
    return new Promise((resolve) => {
      const request = session.request({
        [constants.HTTP2_HEADER_METHOD]: "POST",
        [constants.HTTP2_HEADER_PATH]: `/3/device/${phone.token}`,
        authorization: `bearer ${this.bearer()}`,
        "apns-topic": this.options.topic,
        "apns-push-type": "alert",
        "apns-priority": urgent ? "10" : "5",
        "apns-expiration": String(expires),
      });
      let status = 0;
      let text = "";
      request.setEncoding("utf8");
      request.setTimeout(TIMEOUT_MS, () => request.close(constants.NGHTTP2_CANCEL));
      request.on("response", (headers) => {
        status = Number(headers[constants.HTTP2_HEADER_STATUS] ?? 0);
      });
      request.on("data", (chunk: string) => {
        text += chunk;
      });
      request.on("error", () => undefined);
      request.on("close", () => {
        if (status) this.heardAt.set(session, Date.now());
        else {
          // No answer: the next note gets a new connection, and the others on this one may finish.
          if (this.sessions.get(host) === session) this.sessions.delete(host);
          session.close();
        }
        const reason = /"reason"\s*:\s*"(\w+)"/.exec(text)?.[1];
        resolve({ status, ...(reason ? { reason } : {}) });
      });
      request.end(payload);
    });
  }

  close(): void {
    for (const session of this.sessions.values()) session.close();
  }
}

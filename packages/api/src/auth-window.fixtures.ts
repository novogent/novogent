import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import type { Auth, AuthConfig } from "@novogent/auth";
import z from "zod";

export const env: AuthConfig = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
};

const answerSchema = z.record(z.string(), z.unknown());
export const sessionSchema = z.object({
  session: z.object({ id: z.string(), userAgent: z.string().nullable() }),
  user: z.object({ email: z.string() }),
});

/** A window with its own cookies: the person's browser or the desktop app. */
export class AuthWindow {
  private readonly cookies = new Map<string, string>();
  constructor(
    private auth: Auth,
    private readonly userAgent?: string,
  ) {}

  /** The same window, talking to a server with other settings. */
  at(auth: Auth): this {
    this.auth = auth;
    return this;
  }

  async call(path: string, body?: unknown) {
    const response = await this.auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: env.CORS_ORIGIN,
          ...(this.userAgent ? { "user-agent": this.userAgent } : {}),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookies.size > 0
            ? { cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ") }
            : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const setCookies = response.headers.getSetCookie();
    for (const header of setCookies) {
      const [pair = ""] = header.split(";");
      const at = pair.indexOf("=");
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    // better-auth answers `null` for a window without a session.
    const json = answerSchema.nullable().parse(text ? JSON.parse(text) : {}) ?? {};
    return { status: response.status, json, setCookies };
  }
}

/** The browser of the installation's first account, signed in. */
export async function ownerBrowser(auth: Auth): Promise<AuthWindow> {
  const browser = new AuthWindow(auth);
  const signedUp = await browser.call("/sign-up/email", {
    name: "Owner",
    email: "owner@example.test",
    password: randomBytes(18).toString("base64url"),
  });
  assert.equal(signedUp.status, 200);
  return browser;
}

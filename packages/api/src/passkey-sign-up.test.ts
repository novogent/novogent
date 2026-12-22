import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { passkey as passkeyTable, user } from "@novogent/db/schema/auth";

import { createAuth, type AuthConfig } from "@novogent/auth";
import { createInvitation, revokeInvitation } from "@novogent/auth/invitations";
import { eq } from "drizzle-orm";
import z from "zod";

// Passkey sign-up and sign-in through better-auth's own HTTP handler, the one the server mounts at
// /api/auth/*, with a software authenticator standing in for the browser's. A ceremony made here
// checks the server's side of WebAuthn; the browser's side is the smoke spec's.

const env: AuthConfig = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
  TRUSTED_ORIGINS: "https://tunnel.novogent.example",
};

/** Where a browser opened Novogent: the server address its requests reach, its page and its site. */
type Address = { server: string; origin: string; site: string };

const LOCAL: Address = { server: env.BETTER_AUTH_URL, origin: env.CORS_ORIGIN, site: "localhost" };
// A tunnel's proxy reaches the server over plain HTTP under the address the person opened.
const TUNNEL: Address = {
  server: "http://tunnel.novogent.example",
  origin: "https://tunnel.novogent.example",
  site: "tunnel.novogent.example",
};

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

/** The parts of CBOR a "none" attestation needs: unsigned and negative ints, bytes, text, maps. */
function cbor(value: unknown): Buffer {
  const head = (major: number, length: number): Buffer => {
    if (length < 24) return Buffer.from([(major << 5) | length]);
    if (length < 256) return Buffer.from([(major << 5) | 24, length]);
    const out = Buffer.alloc(3);
    out[0] = (major << 5) | 25;
    out.writeUInt16BE(length, 1);
    return out;
  };
  if (typeof value === "number") return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === "string") {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([head(3, bytes.length), bytes]);
  }
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (value instanceof Map)
    return Buffer.concat([
      head(5, value.size),
      ...[...value].flatMap(([key, item]) => [cbor(key), cbor(item)]),
    ]);
  throw new Error(`cbor: unsupported ${typeof value}`);
}

const b64url = (bytes: Buffer) => bytes.toString("base64url");
const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest();

/** A platform authenticator with one discoverable P-256 credential, as WebAuthn's "none" flow. */
class SoftAuthenticator {
  readonly credentialId = randomBytes(16);
  private readonly keys: { publicKey: KeyObject; privateKey: KeyObject };
  private counter = 0;
  userHandle = "";

  constructor(
    private readonly rpId: string,
    private readonly origin: string,
  ) {
    this.keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  }

  register(options: { challenge: string; user: { id: string } }) {
    this.userHandle = options.user.id;
    const jwk = this.keys.publicKey.export({ format: "jwk" });
    const coseKey = new Map<number, unknown>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(jwk.x ?? "", "base64url")],
      [-3, Buffer.from(jwk.y ?? "", "base64url")],
    ]);
    const idLength = Buffer.alloc(2);
    idLength.writeUInt16BE(this.credentialId.length);
    const authData = Buffer.concat([
      sha256(this.rpId),
      Buffer.from([0x45]), // user present, user verified, attested credential data
      Buffer.alloc(4),
      Buffer.alloc(16),
      idLength,
      this.credentialId,
      cbor(coseKey),
    ]);
    const clientDataJSON = Buffer.from(
      JSON.stringify({
        type: "webauthn.create",
        challenge: options.challenge,
        origin: this.origin,
      }),
    );
    const attestationObject = cbor(
      new Map<string, unknown>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", authData],
      ]),
    );
    return {
      id: b64url(this.credentialId),
      rawId: b64url(this.credentialId),
      type: "public-key",
      authenticatorAttachment: "platform",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64url(clientDataJSON),
        attestationObject: b64url(attestationObject),
        transports: ["internal"],
      },
    };
  }

  authenticate(options: { challenge: string }) {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++this.counter);
    const authData = Buffer.concat([sha256(this.rpId), Buffer.from([0x05]), count]);
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: "webauthn.get", challenge: options.challenge, origin: this.origin }),
    );
    const signature = sign(
      "sha256",
      Buffer.concat([authData, sha256(clientDataJSON)]),
      this.keys.privateKey,
    );
    return {
      id: b64url(this.credentialId),
      rawId: b64url(this.credentialId),
      type: "public-key",
      authenticatorAttachment: "platform",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64url(clientDataJSON),
        authenticatorData: b64url(authData),
        signature: b64url(signature),
        userHandle: this.userHandle,
      },
    };
  }
}

const answerSchema = z.record(z.string(), z.unknown());
const registerOptionsSchema = z.object({
  challenge: z.string(),
  user: z.object({ id: z.string() }),
});
const authenticateOptionsSchema = z.object({ challenge: z.string() });

/** A browser's cookie jar for one origin: it keeps what the server sets and sends it back. */
class Browser {
  private readonly cookies = new Map<string, string>();
  readonly authenticator: SoftAuthenticator;

  constructor(
    private readonly address: Address = LOCAL,
    authenticator?: SoftAuthenticator,
  ) {
    this.authenticator = authenticator ?? new SoftAuthenticator(address.site, address.origin);
  }

  get cookie(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  async call(
    path: string,
    init: { method?: "GET" | "POST"; body?: unknown } = {},
  ): Promise<{ status: number; json: Record<string, unknown> }> {
    const response = await auth.handler(
      new Request(`${this.address.server}/api/auth${path}`, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers: {
          origin: this.address.origin,
          ...(init.body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookies.size > 0 ? { cookie: this.cookie } : {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
    );
    for (const header of response.headers.getSetCookie()) {
      const [pair = ""] = header.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at);
      const value = pair.slice(at + 1);
      if (value === "" || /max-age=0/i.test(header)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await response.text();
    const json = answerSchema.safeParse(text ? JSON.parse(text) : {});
    return { status: response.status, json: json.success ? json.data : {} };
  }

  /** The whole passkey sign-up as the web client runs it; returns the last answer. */
  async signUp(body: { name: string; email: string; invitation?: string }) {
    const started = await this.call("/sign-up/passkey", { body });
    if (started.status !== 200) return started;
    return this.finishSignUp(String(started.json.ticket));
  }

  async finishSignUp(ticket: string) {
    const options = await this.call(
      `/passkey/generate-register-options?context=${encodeURIComponent(ticket)}`,
    );
    if (options.status !== 200) return options;
    const response = this.authenticator.register(registerOptionsSchema.parse(options.json));
    return this.call("/passkey/verify-registration", {
      body: { response, name: "Test passkey", createSession: true },
    });
  }

  async signIn() {
    const options = await this.call("/passkey/generate-authenticate-options");
    assert.equal(options.status, 200);
    const response = this.authenticator.authenticate(authenticateOptionsSchema.parse(options.json));
    return this.call("/passkey/verify-authentication", { body: { response } });
  }

  async sessionUser() {
    const session = await auth.api.getSession({ headers: new Headers({ cookie: this.cookie }) });
    return session?.user ?? null;
  }
}

const person = () => ({
  name: "Test person",
  email: `person-${randomBytes(6).toString("hex")}@example.test`,
});

const accounts = () =>
  store.db.select({ id: user.id, email: user.email, superadmin: user.superadmin }).from(user);

async function ownerAccount(): Promise<{ id: string; browser: Browser }> {
  const browser = new Browser();
  const result = await browser.signUp(person());
  assert.equal(result.status, 200, JSON.stringify(result.json));
  const [row] = await accounts();
  assert.ok(row);
  return { id: row.id, browser };
}

test("the first passkey sign-up creates the superadmin with a session and no password", async () => {
  const browser = new Browser();
  const who = person();
  const result = await browser.signUp(who);
  assert.equal(result.status, 200, JSON.stringify(result.json));

  const rows = await accounts();
  assert.deepEqual(
    rows.map((row) => [row.email, row.superadmin]),
    [[who.email, true]],
  );
  const signedIn = await browser.sessionUser();
  assert.equal(signedIn?.id, rows[0]?.id);
  assert.equal(signedIn?.name, who.name);
  const keys = await store.db.select().from(passkeyTable);
  assert.deepEqual(
    keys.map((key) => key.userId),
    [rows[0]?.id],
  );
  const context = await auth.$context;
  const credentials = await context.internalAdapter.findAccounts(rows[0]?.id ?? "");
  assert.equal(credentials.length, 0);
});

test("a passkey signs the account in again after it signs out", async () => {
  const { id, browser } = await ownerAccount();
  assert.equal((await browser.call("/sign-out", { body: {} })).status, 200);
  assert.equal(await browser.sessionUser(), null);
  const result = await browser.signIn();
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.equal((await browser.sessionUser())?.id, id);
});

test("after the first account a passkey sign-up without an invitation is refused early", async () => {
  await ownerAccount();
  const stranger = new Browser();
  const result = await stranger.call("/sign-up/passkey", { body: person() });
  assert.equal(result.status, 403);
  assert.equal(result.json.code, "SIGN_UP_CLOSED");
  assert.equal((await accounts()).length, 1);
});

test("an invited passkey sign-up creates a member and uses the invitation up", async () => {
  const first = await ownerAccount();
  const created = await createInvitation(store.db, { createdBy: first.id });
  const browser = new Browser();
  const who = person();
  const result = await browser.signUp({ ...who, invitation: created.token });
  assert.equal(result.status, 200, JSON.stringify(result.json));

  const member = (await accounts()).find((row) => row.email === who.email);
  assert.ok(member);
  assert.equal(member.superadmin, null);
  assert.equal((await browser.sessionUser())?.id, member.id);
  const row = await store.db.query.invitation.findFirst({ where: { id: created.invitation.id } });
  assert.ok(row?.usedAt);
  assert.equal(row.usedBy, member.id);

  const again = await new Browser().call("/sign-up/passkey", {
    body: { ...person(), invitation: created.token },
  });
  assert.equal(again.json.code, "INVITATION_USED");
});

test("starting a passkey sign-up uses nothing up; an abandoned one leaves no account", async () => {
  const first = await ownerAccount();
  const created = await createInvitation(store.db, { createdBy: first.id });
  const abandoned = await new Browser().call("/sign-up/passkey", {
    body: { ...person(), invitation: created.token },
  });
  assert.equal(abandoned.status, 200);
  const row = await store.db.query.invitation.findFirst({ where: { id: created.invitation.id } });
  assert.equal(row?.usedAt, null);
  assert.equal((await accounts()).length, 1);
  assert.equal(
    (await new Browser().signUp({ ...person(), invitation: created.token })).status,
    200,
  );
});

test("a name of hidden characters is refused before the passkey prompt and uses nothing up", async () => {
  const first = await ownerAccount();
  const created = await createInvitation(store.db, { createdBy: first.id });
  const invited = { ...person(), invitation: created.token };
  const refused = await new Browser().call("/sign-up/passkey", {
    body: { ...invited, name: "\u200b\u2060" },
  });
  assert.deepEqual([refused.status, refused.json.code], [400, "NAME_INVALID"]);
  assert.equal((await new Browser().signUp({ ...invited, name: "Ada\nLovelace" })).status, 200);
  const [row] = await store.db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.email, invited.email));
  assert.equal(row?.name, "Ada Lovelace");
});

test("an invitation revoked during the passkey prompt creates no account", async () => {
  const first = await ownerAccount();
  const created = await createInvitation(store.db, { createdBy: first.id });
  const browser = new Browser();
  const started = await browser.call("/sign-up/passkey", {
    body: { ...person(), invitation: created.token },
  });
  assert.equal(started.status, 200);
  assert.equal((await revokeInvitation(store.db, created.invitation.id)).ok, true);
  const result = await browser.finishSignUp(String(started.json.ticket));
  assert.equal(result.status, 403);
  assert.equal(result.json.code, "INVITATION_REVOKED");
  assert.equal((await accounts()).length, 1);
  assert.equal(await browser.sessionUser(), null);
  assert.equal((await store.db.select().from(passkeyTable)).length, 1);
});

test("a sign-up ticket finishes one account, and a made-up ticket none", async () => {
  const browser = new Browser();
  const started = await browser.call("/sign-up/passkey", { body: person() });
  const ticket = String(started.json.ticket);
  assert.equal((await browser.finishSignUp(ticket)).status, 200);

  const replay = await new Browser().finishSignUp(ticket);
  assert.equal(replay.json.code, "SIGN_UP_TICKET_INVALID");
  const forged = await new Browser().finishSignUp(randomBytes(32).toString("base64url"));
  assert.equal(forged.json.code, "SIGN_UP_TICKET_INVALID");
  assert.equal((await accounts()).length, 1);
});

test("a passkey sign-up with an email that has an account is refused before the prompt", async () => {
  const first = await ownerAccount();
  const [existing] = await accounts();
  assert.ok(existing);
  const created = await createInvitation(store.db, { createdBy: first.id });
  const result = await new Browser().call("/sign-up/passkey", {
    body: { name: "Someone", email: existing.email.toUpperCase(), invitation: created.token },
  });
  assert.equal(result.status, 422);
  assert.equal(result.json.code, "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL");
});

test("registration options without a session or a ticket are refused", async () => {
  const result = await new Browser().call("/passkey/generate-register-options");
  assert.equal(result.status, 400);
  assert.equal(result.json.code, "SIGN_UP_TICKET_INVALID");
});

test("a signed-in person adds a second passkey to their own account only while recently signed in", async (t) => {
  const { id, browser } = await ownerAccount();
  const laptop = new SoftAuthenticator("localhost", env.CORS_ORIGIN);
  const options = await browser.call("/passkey/generate-register-options");
  assert.equal(options.status, 200);
  const added = await browser.call("/passkey/verify-registration", {
    body: { response: laptop.register(registerOptionsSchema.parse(options.json)) },
  });
  assert.equal(added.status, 200, JSON.stringify(added.json));
  const keys = await store.db.select().from(passkeyTable);
  assert.deepEqual(
    keys.map((key) => key.userId),
    [id, id],
  );
  assert.equal((await accounts()).length, 1);

  const twoDays = 2 * 24 * 60 * 60 * 1000;
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + twoDays });
  const stale = await browser.call("/passkey/generate-register-options");
  assert.equal(stale.status, 403);
  assert.equal(stale.json.code, "SESSION_NOT_FRESH");
});

test("a passkey from another site is refused", async () => {
  const browser = new Browser();
  const started = await browser.call("/sign-up/passkey", { body: person() });
  const options = await browser.call(
    `/passkey/generate-register-options?context=${String(started.json.ticket)}`,
  );
  const phishing = new SoftAuthenticator("localhost", "https://novogent-login.example");
  const result = await browser.call("/passkey/verify-registration", {
    body: {
      response: phishing.register(registerOptionsSchema.parse(options.json)),
      createSession: true,
    },
  });
  assert.equal(result.status, 400);
  assert.equal((await accounts()).length, 0);
});

test("a passkey made at one trusted address signs in there and not at another", async () => {
  const tunnel = new Browser(TUNNEL);
  const signedUp = await tunnel.signUp(person());
  assert.equal(signedUp.status, 200, JSON.stringify(signedUp.json));
  const again = await new Browser(TUNNEL, tunnel.authenticator).signIn();
  assert.equal(again.status, 200, JSON.stringify(again.json));
  const elsewhere = await new Browser(LOCAL, tunnel.authenticator).signIn();
  assert.notEqual(elsewhere.status, 200);
});

test("an address the server does not trust cannot choose the passkeys' site", async () => {
  const stranger = new Browser({
    server: "http://novogent-login.example",
    origin: "https://novogent-login.example",
    site: "novogent-login.example",
  });
  const options = await stranger.call("/passkey/generate-authenticate-options");
  assert.equal(options.status, 200);
  assert.equal(options.json.rpId, "localhost");
});

test("a passkey account sets a fallback password once and can sign in with it", async () => {
  const browser = new Browser();
  const who = person();
  assert.equal((await browser.signUp(who)).status, 200);
  const password = randomBytes(18).toString("base64url");

  const set = await browser.call("/password/set", { body: { newPassword: password } });
  assert.equal(set.status, 200, JSON.stringify(set.json));
  const again = await browser.call("/password/set", { body: { newPassword: password } });
  assert.equal(again.json.code, "PASSWORD_ALREADY_SET");

  const other = new Browser();
  const signedIn = await other.call("/sign-in/email", { body: { email: who.email, password } });
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.json));
  assert.equal((await other.sessionUser())?.email, who.email);
});

test("a fallback password needs a recent sign-in, a session and a long enough password", async (t) => {
  const { browser } = await ownerAccount();
  const short = await browser.call("/password/set", { body: { newPassword: "short" } });
  assert.equal(short.json.code, "PASSWORD_TOO_SHORT");
  const stranger = await new Browser().call("/password/set", {
    body: { newPassword: randomBytes(18).toString("base64url") },
  });
  assert.equal(stranger.status, 401);

  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 2 * 24 * 60 * 60 * 1000 });
  const stale = await browser.call("/password/set", {
    body: { newPassword: randomBytes(18).toString("base64url") },
  });
  assert.equal(stale.status, 403);
  assert.equal(stale.json.code, "SESSION_NOT_FRESH");
});

test("the only passkey of an account without a password cannot be removed", async () => {
  const { browser } = await ownerAccount();
  const [key] = await store.db.select().from(passkeyTable);
  assert.ok(key);
  const refused = await browser.call("/passkey/delete-passkey", { body: { id: key.id } });
  assert.equal(refused.status, 400);
  assert.equal(refused.json.code, "LAST_WAY_IN");
  assert.equal((await store.db.select().from(passkeyTable)).length, 1);

  const password = randomBytes(18).toString("base64url");
  assert.equal(
    (await browser.call("/password/set", { body: { newPassword: password } })).status,
    200,
  );
  const removed = await browser.call("/passkey/delete-passkey", { body: { id: key.id } });
  assert.equal(removed.status, 200, JSON.stringify(removed.json));
  assert.equal((await store.db.select().from(passkeyTable)).length, 0);
});

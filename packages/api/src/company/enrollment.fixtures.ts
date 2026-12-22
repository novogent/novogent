import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { TestContext } from "node:test";

import type { Session } from "@novogent/auth";
import { session, user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { createRouterClient } from "@orpc/server";

import { NOVOGENT_VERSION } from "../version";
import { enrolledKey, pairingKeys, type MachineEntry } from "./handshake";
import { bindTestProfiles } from "./identity.fixtures";
import { CompanyHermes, companyBots } from "./installations";
import { PeerHost, peerRouter, type PeerSession } from "./peer";
import { RemoteHome } from "./remote";

const secret = () => randomBytes(32).toString("base64url");
const identity = "b".repeat(32);

type Said = Pick<MachineEntry, "address" | "replacement"> & { credential: string; grant?: string };

export async function enrollmentFixture(t: TestContext) {
  const store = createTestDatabase();
  const { db } = store;
  const [person] = await db
    .insert(user)
    .values({
      id: randomUUID(),
      name: "Owner",
      email: randomUUID() + "@example.test",
      superadmin: true,
    })
    .returning();
  assert.ok(person);
  const [account] = await db
    .insert(session)
    .values({
      id: randomUUID(),
      token: secret(),
      userId: person.id,
      expiresAt: new Date(Date.now() + 3600_000),
      updatedAt: new Date(),
    })
    .returning();
  assert.ok(account);
  const owner: Session = { user: { ...person, superadmin: true }, session: account };
  const hub = () =>
    new HermesHub({
      install: { home: "unused", bin: "unused", agentDir: "unused", version: HERMES_MIN_VERSION },
    });
  const first = hub();
  const second = hub();
  await bindTestProfiles(db, first, ["default"]);
  const installations = new CompanyHermes(db, async () => first);
  await installations.resolve();
  t.after(async () => {
    await installations.close();
    await second.close();
    store.close();
  });
  const authority = installations.enrollment;
  const machines = () => authority.list(owner);
  const primary = (await machines())[0];
  assert.ok(primary);
  const company = primary.id;
  const issue = async (id?: string) => {
    const { code } = await authority.issue(owner, id ? { id } : { label: "Studio" });
    const [root, grant] = code.split(".");
    assert.equal(root, company);
    assert.ok(grant);
    return grant;
  };
  /** Enters as a machine that proved `credential`, and `grant` while pairing. */
  const enter = (home: RemoteHome, { credential, grant, ...said }: Said) =>
    authority.accept(home, {
      ...said,
      key: enrolledKey(credential),
      pairing: grant === undefined ? undefined : pairingKeys(grant).id,
    });
  let contacts = 0;
  second.discover = async () => {
    contacts++;
    return {
      identity,
      profiles: [
        { profile: { name: "default", is_default: true }, previousNames: [], proof: "1:2:3" },
      ],
    };
  };
  const connect = (installation = identity, root = company) => {
    const link: PeerSession = {
      company: root,
      installation,
      connection: randomUUID(),
      version: NOVOGENT_VERSION,
      hermes: HERMES_MIN_VERSION,
    };
    const lifetime = new AbortController();
    const client = createRouterClient(peerRouter, {
      context: { session: link, host: new PeerHost(second, link), lifetime: lifetime.signal },
    });
    return new RemoteHome(link, client, () => lifetime.abort());
  };
  const roster = () => companyBots({ db, installations, hermes: installations.resolve });
  return {
    db,
    owner,
    installations,
    authority,
    enter,
    connect,
    issue,
    machines,
    roster,
    primary,
    second,
    contacts: () => contacts,
  };
}

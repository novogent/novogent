import { lstatSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { UNBOUND_BOT } from "@novogent/db/binding-schema";
import { installIdSchema, PROFILE_NAME } from "@novogent/hermes";
import { z } from "zod";

const proofSchema = z.string().regex(/^[0-9]+:[0-9]+:[0-9]+$/);
const bindingSchema = z.strictObject({
  botId: z.string().regex(/^b~[a-f0-9]{32}$/),
  profile: z.string().regex(PROFILE_NAME),
  proof: proofSchema,
});

/** Only the protected archive carries these identities and directory proofs. */
export const recoveryHomeSchema = z
  .strictObject({
    id: z.uuid(),
    identity: installIdSchema,
    primary: z.boolean(),
    version: z.string().min(1).max(64).nullable(),
    bindings: z.array(bindingSchema),
  })
  .refine(
    ({ primary, version, bindings }) =>
      (!primary || version === null) &&
      ((!primary && bindings.length === 0) ||
        bindings.some(({ profile }) => profile === "default")) &&
      new Set(bindings.map(({ botId }) => botId)).size === bindings.length &&
      new Set(bindings.map(({ profile }) => profile)).size === bindings.length &&
      new Set(bindings.map(({ proof }) => proof)).size === bindings.length,
  );
export type RecoveryHome = z.infer<typeof recoveryHomeSchema>;

function invalid(): never {
  throw new Error("Inconsistent Hermes recovery ledger");
}

function checkSnapshot(db: DatabaseSync) {
  if (
    db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok" ||
    db.prepare("PRAGMA foreign_key_check").get()
  )
    throw new Error("The backup database failed its integrity checks");
  if (db.prepare(UNBOUND_BOT).get()) throw new Error("The backup contains unbound Bot references");
  // Resolve the columns needed to invalidate grants before any restore can start.
  db.prepare(`
    SELECT user.superadmin, user.closed_at, person_permission.can_make_bots, account.user_id, passkey.user_id, session.user_id,
           device_code.id, verification.id, invitation.used_at, invitation.revoked_at,
           template_share.stopped_at, hermes_peer.credential_digest, hermes_peer.paused,
           hermes_directory.installation_id
    FROM user, person_permission, account, passkey, session, device_code, verification, invitation,
         template_share, hermes_peer, hermes_directory LIMIT 0
  `);
  // The shipped database has no triggers. A snapshot cannot supply code for the reset.
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'trigger' LIMIT 1").get()) invalid();
}

/** Read the registry itself. A lost pairing or an offline peer still needs recovery coverage. */
function readLedger(db: DatabaseSync): RecoveryHome[] {
  checkSnapshot(db);
  const homes = new Map<string, RecoveryHome>();
  const identities = new Set<string>();
  const admitted = new Set<string>();
  const installations = db
    .prepare(`
    SELECT h.id, h.identity, h.is_primary, h.revoked_at, p.version, p.admitted_at
    FROM hermes_installation h LEFT JOIN hermes_peer p ON p.installation_id = h.id
    ORDER BY h.id
  `)
    .all();
  for (const row of installations) {
    if (row.revoked_at !== null) continue;
    if (row.is_primary !== 0 && row.is_primary !== 1) invalid();
    const id = z.uuid().safeParse(row.id);
    const identity = installIdSchema.safeParse(row.identity);
    const version = recoveryHomeSchema.shape.version.safeParse(row.version);
    if (
      !id.success ||
      !identity.success ||
      !version.success ||
      homes.has(id.data) ||
      identities.has(identity.data)
    )
      invalid();
    identities.add(identity.data);
    if (row.admitted_at !== null) admitted.add(id.data);
    homes.set(id.data, {
      id: id.data,
      identity: identity.data,
      primary: row.is_primary === 1,
      version: version.data,
      bindings: [],
    });
  }
  const active = [...homes.values()];
  if (installations.length && active.filter(({ primary }) => primary).length !== 1) invalid();
  const bots = new Set<string>();
  const rows = db
    .prepare(`
    SELECT id, installation_id, bot_id, profile, proof, is_main FROM bot_binding
    WHERE retired_at IS NULL ORDER BY installation_id, profile
  `)
    .all();
  for (const row of rows) {
    if (!z.uuid().safeParse(row.id).success || typeof row.installation_id !== "string") invalid();
    const home = homes.get(row.installation_id);
    const binding = bindingSchema.safeParse({
      botId: row.bot_id,
      profile: row.profile,
      proof: row.proof,
    });
    if (!home || !binding.success || bots.has(binding.data.botId)) invalid();
    if (row.is_main !== Number(home.primary && binding.data.profile === "default")) invalid();
    bots.add(binding.data.botId);
    home.bindings.push(binding.data);
  }
  // Pairing precedes the first verified roster. An admitted home has already had one.
  for (const home of active) {
    if (admitted.has(home.id) && !home.bindings.length) invalid();
    if (!recoveryHomeSchema.safeParse(home).success) invalid();
  }
  return active;
}

export function recoveryLedger(databaseFile: string): RecoveryHome[] {
  if (!lstatSync(databaseFile).isFile()) invalid();
  const db = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    db.exec("PRAGMA trusted_schema = OFF; BEGIN");
    return readLedger(db);
  } finally {
    db.close();
  }
}

// Compare the binding interval, since restoring a verified primary changes its directory proofs.
// A missing skill choice can grant access again when the default for new Bots is on.
const trustColumns = [
  [
    `id, email, email_verified, coalesce(superadmin, 0), coalesce(two_factor_enabled, 0),
      closed_at IS NULL`,
    "user",
  ],
  ["id, user_id, account_id, provider_id, password", "account"],
  ["id, user_id, public_key, credential_id, counter", "passkey"],
  ["id, user_id, secret, backup_codes", "two_factor WHERE verified = 1"],
  ["id, identity, is_primary", "hermes_installation WHERE revoked_at IS NULL"],
  ["id, installation_id, bot_id, profile, is_main", "bot_binding WHERE retired_at IS NULL"],
  ["bot_id, skill, use", "skill_reader"],
] as const;

/** Before replacing a stopped company, refuse any change to who can sign in or receive work. */
export function checkLiveTrust(liveFile: string, snapshotFile: string): void {
  if (!lstatSync(liveFile).isFile() || !lstatSync(snapshotFile).isFile()) invalid();
  const db = new DatabaseSync(liveFile, { readOnly: true });
  try {
    db.exec(
      "PRAGMA trusted_schema = OFF; PRAGMA query_only = ON; PRAGMA temp_store = MEMORY; BEGIN",
    );
    const homes = readLedger(db);
    // A clean install may already have discovered its empty default profile. A retired
    // binding or a revoked installation still belongs to the previous company's history.
    const initialized = db
      .prepare(`
      SELECT 1 FROM user
      UNION ALL SELECT 1 FROM hermes_installation WHERE is_primary = 0 OR revoked_at IS NOT NULL
      UNION ALL SELECT 1 FROM bot_binding WHERE profile <> 'default' OR retired_at IS NOT NULL
      UNION ALL SELECT 1 FROM skill_reader LIMIT 1
    `)
      .get();
    if (!initialized) return;
    if (!homes.some((home) => home.primary)) invalid();

    // Keep login material inside SQLite. Neither a difference nor the error exposes its value.
    db.prepare("ATTACH DATABASE ? AS saved").run(snapshotFile);
    for (const [columns, table] of trustColumns) {
      const live = `SELECT ${columns} FROM main.${table}`;
      const saved = `SELECT ${columns} FROM saved.${table}`;
      if (
        db
          .prepare(`SELECT 1 WHERE EXISTS (${live} EXCEPT ${saved})
                       OR EXISTS (${saved} EXCEPT ${live})`)
          .get()
      )
        throw new Error("The backup would replace current company access");
    }
  } finally {
    db.close();
  }
}

/** Only the isolated restore copy is writable. Preserve historical ownership intervals. */
export function resetRestoredTrust(
  databaseFile: string,
  primary: RecoveryHome | null,
  newProofs: ReadonlyMap<string, string>,
): void {
  if (!lstatSync(databaseFile).isFile()) invalid();
  const db = new DatabaseSync(databaseFile);
  try {
    db.exec("PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON; BEGIN IMMEDIATE");
    const expected = readLedger(db).find((home) => home.primary) ?? null;
    const supplied = recoveryHomeSchema.nullable().safeParse(primary);
    if (!supplied.success || JSON.stringify(supplied.data) !== JSON.stringify(expected)) invalid();
    if (
      newProofs.size !== (expected?.bindings.length ?? 0) ||
      new Set(newProofs.values()).size !== newProofs.size
    )
      invalid();
    if (expected) {
      const updates = expected.bindings.map(({ profile, botId }) => {
        const proof = newProofs.get(profile);
        if (!proof || !proofSchema.safeParse(proof).success) invalid();
        return { botId, profile, proof };
      });
      // The new proofs may permute the old ones. Free the unique slots within this transaction.
      db.prepare(`UPDATE bot_binding SET proof = 'restoring:' || id
                  WHERE installation_id = ? AND retired_at IS NULL`).run(expected.id);
      const update = db.prepare(`
        UPDATE bot_binding SET proof = ?
        WHERE installation_id = ? AND bot_id = ? AND profile = ? AND retired_at IS NULL
      `);
      for (const { botId, profile, proof } of updates)
        if (update.run(proof, expected.id, botId, profile).changes !== 1) invalid();
    }
    db.exec(`
      UPDATE hermes_peer SET credential_digest = NULL, paused = 1;
      DELETE FROM hermes_directory;
      DELETE FROM session;
      DELETE FROM device_code;
      DELETE FROM verification;
      UPDATE invitation SET revoked_at = cast(unixepoch('subsecond') * 1000 AS integer)
        WHERE used_at IS NULL AND revoked_at IS NULL;
      UPDATE template_share SET stopped_at = cast(unixepoch('subsecond') * 1000 AS integer)
        WHERE stopped_at IS NULL;
      COMMIT;
    `);
  } finally {
    // Closing a connection with an uncommitted transaction rolls the whole reset back.
    db.close();
  }
}

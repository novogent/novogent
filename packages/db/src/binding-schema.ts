// SQLite resolves every column even on an empty installation. A table name or a manifest
// alone cannot establish that the database holds the owner of each Bot.
export const BINDING_SCHEMA_CHECK = `
  SELECT h.id, h.identity, h.is_primary, h.enrolled_at, h.revoked_at,
         b.id, b.bot_id, b.installation_id, b.profile, b.proof, b.is_main, b.bound_at, b.retired_at
  FROM hermes_installation AS h JOIN bot_binding AS b ON h.id = b.installation_id
  LIMIT 0
`;

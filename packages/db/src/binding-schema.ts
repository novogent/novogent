import { randomBytes } from "node:crypto";

export const newBotId = () => `b~${randomBytes(16).toString("hex")}`;

/** The `memory_receipt` of a company whose memories Honcho still names by Hermes profile. */
export const MEMORY_NAMES = "memory-names";

// SQLite resolves every named column even when the registry is empty. Retired bindings
// still own their old records, including after another Bot takes the same profile name.
export const UNBOUND_BOT = `
  WITH history AS (
    SELECT h.id AS home_id, h.identity, h.is_primary, h.enrolled_at, h.revoked_at,
           b.id, b.bot_id, b.installation_id, b.profile, b.proof, b.is_main, b.bound_at, b.retired_at
    FROM hermes_installation AS h JOIN bot_binding AS b ON h.id = b.installation_id
  ), used(id) AS (
    SELECT substr(id, 5) FROM org_member WHERE id GLOB 'bot:*'
    UNION ALL SELECT substr(reports_to, 5) FROM org_member WHERE reports_to GLOB 'bot:*'
    UNION ALL SELECT substr(team, 5) FROM budget_rule WHERE team GLOB 'bot:*'
    UNION ALL SELECT bot_id FROM budget_rule
    UNION ALL SELECT bot_id FROM budget_reading
    UNION ALL SELECT bot_id FROM budget_event
    UNION ALL SELECT bot_id FROM backup_reply
    UNION ALL SELECT bot_id FROM bot_action
    UNION ALL SELECT bot_id FROM bot_card
    UNION ALL SELECT bot_id FROM carry_on
    UNION ALL SELECT bot_id FROM chat_pin
    UNION ALL SELECT bot_id FROM decision
    UNION ALL SELECT bot_id FROM file_restore
    UNION ALL SELECT bot_id FROM lookout_note
    UNION ALL SELECT bot_id FROM notification_bot
    UNION ALL SELECT bot_id FROM notification_device_bot
    UNION ALL SELECT bot_id FROM notification_routine
    UNION ALL SELECT bot_id FROM report
    UNION ALL SELECT bot_id FROM routine_setting
    UNION ALL SELECT bot_id FROM saved_message
    UNION ALL SELECT bot_id FROM template_share
    UNION ALL SELECT bot FROM app_version
    UNION ALL SELECT assignee FROM work_link
    UNION ALL SELECT assigned_by FROM work_link
    UNION ALL SELECT review_bot FROM operating_policy
    UNION ALL SELECT memory_bot FROM memory_service
    UNION ALL SELECT subject FROM template_install WHERE kind = 'role'
    UNION ALL SELECT actor_id FROM app_record WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM app_version WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM audit_entry WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM budget_event WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM chat_view WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM decision WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM goal_measurement WHERE actor_kind = 'bot'
    UNION ALL SELECT actor_id FROM template_install WHERE actor_kind = 'bot'
  )
  SELECT 1 FROM used WHERE id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM history WHERE history.bot_id = used.id
  ) LIMIT 1
`;

CREATE TABLE `account` (
	`id` text PRIMARY KEY,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `device_code` (
	`id` text PRIMARY KEY,
	`device_code` text NOT NULL,
	`user_code` text NOT NULL,
	`user_id` text,
	`expires_at` integer NOT NULL,
	`status` text NOT NULL,
	`last_polled_at` integer,
	`polling_interval` integer,
	`client_id` text,
	`scope` text
);
--> statement-breakpoint
CREATE TABLE `passkey` (
	`id` text PRIMARY KEY,
	`name` text,
	`public_key` text NOT NULL,
	`user_id` text NOT NULL,
	`credential_id` text NOT NULL,
	`counter` integer NOT NULL,
	`device_type` text NOT NULL,
	`backed_up` integer NOT NULL,
	`transports` text,
	`created_at` integer,
	`aaguid` text,
	CONSTRAINT `fk_passkey_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL UNIQUE,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text NOT NULL UNIQUE,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`superadmin` integer UNIQUE
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invitation` (
	`id` text PRIMARY KEY,
	`secret_hash` text NOT NULL,
	`label` text,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`used_by` text,
	`revoked_at` integer,
	CONSTRAINT `fk_invitation_created_by_user_id_fk` FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_invitation_used_by_user_id_fk` FOREIGN KEY (`used_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `notification_bot` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`level` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `notification_bot_pk` PRIMARY KEY(`user_id`, `bot_id`),
	CONSTRAINT `fk_notification_bot_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_device` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`session_id` text NOT NULL,
	`transport` text NOT NULL,
	`endpoint` text NOT NULL UNIQUE,
	`p256dh` text,
	`auth` text,
	`language` text NOT NULL,
	`label` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`bot_default` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_notification_device_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_notification_device_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_device_bot` (
	`device_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`level` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `notification_device_bot_pk` PRIMARY KEY(`device_id`, `bot_id`),
	CONSTRAINT `fk_notification_device_bot_device_id_notification_device_id_fk` FOREIGN KEY (`device_id`) REFERENCES `notification_device`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_routine` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `notification_routine_pk` PRIMARY KEY(`user_id`, `bot_id`, `routine_id`),
	CONSTRAINT `fk_notification_routine_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_setting` (
	`user_id` text PRIMARY KEY,
	`hide_content` integer DEFAULT false NOT NULL,
	`bot_default` text DEFAULT 'all' NOT NULL,
	`quiet_start` integer,
	`quiet_end` integer,
	`time_zone` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_notification_setting_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `push_key` (
	`id` text PRIMARY KEY,
	`public_key` text NOT NULL,
	`private_key` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit_entry` (
	`id` text PRIMARY KEY,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`subject` text NOT NULL,
	`subject_id` text NOT NULL,
	`before` text,
	`after` text,
	`undoes` text,
	`undone_by` text
);
--> statement-breakpoint
CREATE TABLE `company_appearance` (
	`id` text PRIMARY KEY,
	`hue` integer NOT NULL,
	`colour` text,
	`logo` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `decision` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`bot_id` text,
	`card_id` text,
	`title` text,
	`detail` text,
	`level` integer,
	`options` text,
	`recommendation` text,
	`cost_of_waiting` text,
	`silence_default` text,
	`deadline` integer,
	`data` text,
	`status` text NOT NULL,
	`choice` text,
	`note` text,
	`settled_by_kind` text,
	`settled_by` text,
	`settled_at` integer,
	`reverses` text,
	`delivered_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `operating_policy` (
	`id` text PRIMARY KEY,
	`levels` text NOT NULL,
	`spend_limit_cents` integer NOT NULL,
	`closed_list` text NOT NULL,
	`approval_mode` text NOT NULL,
	`hold_sends` integer DEFAULT false NOT NULL,
	`review_bot` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `budget_event` (
	`id` text PRIMARY KEY,
	`rule_id` text NOT NULL,
	`bot_id` text,
	`month` text NOT NULL,
	`kind` text NOT NULL,
	`spent_cents` integer NOT NULL,
	`limit_cents` integer NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`data` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `budget_reading` (
	`bot_id` text PRIMARY KEY,
	`month` text NOT NULL,
	`baseline` text NOT NULL,
	`latest` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `budget_rule` (
	`id` text PRIMARY KEY,
	`bot_id` text,
	`limit_cents` integer NOT NULL,
	`warn_percent` integer NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `goal` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`target` real NOT NULL,
	`unit` text NOT NULL,
	`source_file` text,
	`archived_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `goal_measurement` (
	`id` text PRIMARY KEY,
	`goal_id` text NOT NULL,
	`value` real NOT NULL,
	`unit` text NOT NULL,
	`source_file` text NOT NULL,
	`note` text,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `project` (
	`id` text PRIMARY KEY,
	`goal_id` text NOT NULL,
	`title` text NOT NULL,
	`archived_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_link` (
	`card_id` text PRIMARY KEY,
	`goal_id` text,
	`project_id` text,
	`title` text NOT NULL,
	`assignee` text NOT NULL,
	`assigned_by` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `org_member` (
	`id` text PRIMARY KEY,
	`title` text,
	`reports_to` text,
	`keeps` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`bot_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`card_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `chat_pin` (
	`bot_id` text NOT NULL,
	`topic` text,
	`row_id` integer NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`at` integer,
	`pinned_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `chat_pin_pk` PRIMARY KEY(`bot_id`, `row_id`),
	CONSTRAINT `fk_chat_pin_pinned_by_user_id_fk` FOREIGN KEY (`pinned_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `whats_new_seen` (
	`user_id` text PRIMARY KEY,
	`version` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_whats_new_seen_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `user_appearance` (
	`user_id` text PRIMARY KEY,
	`theme` text,
	`text_size` text,
	`language` text,
	`list_width` integer,
	`list_folded` integer DEFAULT false NOT NULL,
	`panel_width` integer,
	`section_order` text,
	`folded_sections` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_user_appearance_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `template_share` (
	`id` text PRIMARY KEY,
	`token_hash` text NOT NULL UNIQUE,
	`bot_id` text NOT NULL,
	`files` text NOT NULL,
	`parts` text NOT NULL,
	`shared_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`stopped_at` integer,
	CONSTRAINT `fk_template_share_shared_by_user_id_fk` FOREIGN KEY (`shared_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `bot_card` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`due_at` integer,
	`show_at` integer NOT NULL,
	`task_id` text,
	`rating` text,
	`rated_by` text,
	`postponed` integer DEFAULT 0 NOT NULL,
	`done_at` integer,
	`done_by` text,
	`told_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_bot_card_rated_by_user_id_fk` FOREIGN KEY (`rated_by`) REFERENCES `user`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_bot_card_done_by_user_id_fk` FOREIGN KEY (`done_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `memory_service` (
	`id` text PRIMARY KEY,
	`enabled` integer NOT NULL,
	`url` text NOT NULL,
	`key` text NOT NULL,
	`workspace` text NOT NULL,
	`recall_tokens` integer NOT NULL,
	`memory_bot` text,
	`connected_by` text,
	`connected_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_memory_service_connected_by_user_id_fk` FOREIGN KEY (`connected_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `deviceCode_deviceCode_uidx` ON `device_code` (`device_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `deviceCode_userCode_uidx` ON `device_code` (`user_code`);--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`user_id`);--> statement-breakpoint
CREATE INDEX `passkey_credentialID_idx` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `invitation_createdAt_idx` ON `invitation` (`created_at`);--> statement-breakpoint
CREATE INDEX `notification_device_userId_idx` ON `notification_device` (`user_id`);--> statement-breakpoint
CREATE INDEX `notification_device_sessionId_idx` ON `notification_device` (`session_id`);--> statement-breakpoint
CREATE INDEX `audit_entry_subject_idx` ON `audit_entry` (`subject`,`subject_id`,`at`);--> statement-breakpoint
CREATE INDEX `audit_entry_at_idx` ON `audit_entry` (`at`);--> statement-breakpoint
CREATE INDEX `decision_status_idx` ON `decision` (`status`,`deadline`);--> statement-breakpoint
CREATE INDEX `decision_delivery_idx` ON `decision` (`status`,`delivered_at`);--> statement-breakpoint
CREATE INDEX `decision_createdAt_idx` ON `decision` (`created_at`);--> statement-breakpoint
CREATE INDEX `decision_botId_idx` ON `decision` (`bot_id`);--> statement-breakpoint
CREATE INDEX `budget_event_rule_idx` ON `budget_event` (`rule_id`,`month`,`at`);--> statement-breakpoint
CREATE INDEX `budget_event_bot_idx` ON `budget_event` (`bot_id`,`at`);--> statement-breakpoint
CREATE INDEX `goal_archivedAt_idx` ON `goal` (`archived_at`);--> statement-breakpoint
CREATE INDEX `goal_measurement_goal_idx` ON `goal_measurement` (`goal_id`,`at`);--> statement-breakpoint
CREATE INDEX `project_goalId_idx` ON `project` (`goal_id`);--> statement-breakpoint
CREATE INDEX `work_link_goalId_idx` ON `work_link` (`goal_id`);--> statement-breakpoint
CREATE INDEX `work_link_projectId_idx` ON `work_link` (`project_id`);--> statement-breakpoint
CREATE INDEX `org_member_reportsTo_idx` ON `org_member` (`reports_to`);--> statement-breakpoint
CREATE INDEX `report_created_idx` ON `report` (`created_at`);--> statement-breakpoint
CREATE INDEX `template_share_bot_idx` ON `template_share` (`bot_id`);--> statement-breakpoint
CREATE INDEX `bot_card_bot_idx` ON `bot_card` (`bot_id`);--> statement-breakpoint
CREATE INDEX `bot_card_open_idx` ON `bot_card` (`done_at`,`show_at`);
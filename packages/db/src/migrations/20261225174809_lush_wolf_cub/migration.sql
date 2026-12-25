CREATE TABLE `connection_state` (
	`bot_id` text NOT NULL,
	`name` text NOT NULL,
	`state` text DEFAULT 'ok' NOT NULL,
	`since` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`connected_by` text,
	CONSTRAINT `connection_state_pk` PRIMARY KEY(`bot_id`, `name`),
	CONSTRAINT `fk_connection_state_connected_by_user_id_fk` FOREIGN KEY (`connected_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `repair` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`cause` text NOT NULL,
	`installation_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`subject` text NOT NULL,
	`model` text,
	`name` text NOT NULL,
	`for_user` text,
	`covered` integer DEFAULT false NOT NULL,
	`failed` text DEFAULT '[]' NOT NULL,
	`since` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`asked_at` integer,
	`asked` integer DEFAULT 0 NOT NULL,
	`closed_at` integer,
	CONSTRAINT `fk_repair_for_user_user_id_fk` FOREIGN KEY (`for_user`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `routine_watch` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`run_at` integer,
	`explained` integer DEFAULT false NOT NULL,
	`cause` text,
	`failures` integer DEFAULT 0 NOT NULL,
	`first_at` integer,
	`sources` text DEFAULT '[]' NOT NULL,
	CONSTRAINT `routine_watch_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);
--> statement-breakpoint
CREATE TABLE `work_hold` (
	`bot_id` text NOT NULL,
	`kind` text NOT NULL,
	`work_id` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`cause` text NOT NULL,
	`repair_id` text,
	`state` text DEFAULT 'held' NOT NULL,
	`reason` text,
	`times` integer,
	`due_at` integer,
	`until` integer,
	`skip` integer DEFAULT false NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `work_hold_pk` PRIMARY KEY(`bot_id`, `kind`, `work_id`),
	CONSTRAINT `fk_work_hold_repair_id_repair_id_fk` FOREIGN KEY (`repair_id`) REFERENCES `repair`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `work_hold_repair_idx` ON `work_hold` (`repair_id`);
CREATE TABLE `chat_wait` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`topic` text,
	`user_id` text NOT NULL,
	`condition` text NOT NULL,
	`label` text NOT NULL,
	`next` text NOT NULL,
	`until` integer NOT NULL,
	`due` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`looked_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`ended_at` integer,
	`end` text,
	`ended_by` text,
	CONSTRAINT `fk_chat_wait_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_chat_wait_ended_by_user_id_fk` FOREIGN KEY (`ended_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `routine_call` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`event` text,
	`outcome` text NOT NULL,
	`reason` text,
	`rule` text,
	`trial` integer DEFAULT false NOT NULL,
	`times` integer DEFAULT 1 NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `chat_wait_chat_idx` ON `chat_wait` (`bot_id`,`ended_at`);--> statement-breakpoint
CREATE INDEX `routine_call_routine_idx` ON `routine_call` (`bot_id`,`routine_id`,`id`);
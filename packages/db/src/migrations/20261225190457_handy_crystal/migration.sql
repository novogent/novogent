CREATE TABLE `trash` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`name` text,
	`installation_id` text,
	`profile` text,
	`proof` text,
	`archived` integer DEFAULT false NOT NULL,
	`deleted_by` text,
	`deleted_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`failure` text,
	`tried_at` integer
);
--> statement-breakpoint
CREATE TABLE `model_choice` (
	`id` text PRIMARY KEY,
	`service` text NOT NULL,
	`model` text NOT NULL,
	`own` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `team_pause` (
	`team` text PRIMARY KEY,
	`paused_by` text,
	`paused_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_plea` (
	`bot_id` text NOT NULL,
	`user_id` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `work_plea_pk` PRIMARY KEY(`bot_id`, `user_id`),
	CONSTRAINT `fk_work_plea_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `later_message` ADD `held_since` integer;--> statement-breakpoint
CREATE INDEX `trash_bot_idx` ON `trash` (`bot_id`,`topic`);
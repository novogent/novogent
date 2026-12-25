CREATE TABLE `left_out` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`for_user` text,
	`title` text NOT NULL,
	`reason` text NOT NULL,
	`source` text,
	`raised_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_left_out_for_user_user_id_fk` FOREIGN KEY (`for_user`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `personal_look` (
	`user_id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_personal_look_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `routine_offer` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`for_user` text,
	`name` text NOT NULL,
	`why` text NOT NULL,
	`instruction` text NOT NULL,
	`when` text NOT NULL,
	`timezone` text,
	`accounts` text DEFAULT '[]' NOT NULL,
	`sends` integer DEFAULT false NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`decided_by` text,
	`decided_at` integer,
	`routine_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_routine_offer_for_user_user_id_fk` FOREIGN KEY (`for_user`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_routine_offer_decided_by_user_id_fk` FOREIGN KEY (`decided_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `writing_style` (
	`user_id` text PRIMARY KEY,
	`lines` text DEFAULT '' NOT NULL,
	`allowed_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer,
	CONSTRAINT `fk_writing_style_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `left_out_bot_idx` ON `left_out` (`bot_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `routine_offer_state_idx` ON `routine_offer` (`state`,`created_at`);
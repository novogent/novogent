CREATE TABLE `chat_seen` (
	`user_id` text NOT NULL,
	`chat` text NOT NULL,
	`seen` integer NOT NULL,
	CONSTRAINT `chat_seen_pk` PRIMARY KEY(`user_id`, `chat`),
	CONSTRAINT `fk_chat_seen_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `reminder` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`chat` text NOT NULL,
	`row_id` integer,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`remind_at` integer NOT NULL,
	`told_at` integer,
	`done_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_reminder_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `saved_message` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`text` text NOT NULL,
	`bot_id` text,
	`shared` integer DEFAULT false NOT NULL,
	`position` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_saved_message_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `reminder_user_idx` ON `reminder` (`user_id`);--> statement-breakpoint
CREATE INDEX `saved_message_user_idx` ON `saved_message` (`user_id`);
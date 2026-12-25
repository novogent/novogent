CREATE TABLE `later_file` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`message_id` text,
	`place` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`size` integer NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`bytes` blob NOT NULL,
	CONSTRAINT `fk_later_file_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_later_file_message_id_later_message_id_fk` FOREIGN KEY (`message_id`) REFERENCES `later_message`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `later_message` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`chat` text NOT NULL,
	`text` text NOT NULL,
	`audience` text,
	`send_at` integer NOT NULL,
	`state` text DEFAULT 'waiting' NOT NULL,
	`problem` text,
	`version` integer DEFAULT 1 NOT NULL,
	`taken_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_later_message_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `later_file_message_idx` ON `later_file` (`message_id`);--> statement-breakpoint
CREATE INDEX `later_file_user_idx` ON `later_file` (`user_id`);--> statement-breakpoint
CREATE INDEX `later_message_user_idx` ON `later_message` (`user_id`);--> statement-breakpoint
CREATE INDEX `later_message_due_idx` ON `later_message` (`state`,`send_at`);
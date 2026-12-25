CREATE TABLE `group_hold` (
	`conversation` text NOT NULL,
	`bot_id` text NOT NULL,
	`kind` text NOT NULL,
	`profile` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`after` integer NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `group_hold_pk` PRIMARY KEY(`conversation`, `bot_id`, `kind`),
	CONSTRAINT `fk_group_hold_conversation_shared_conversation_id_fk` FOREIGN KEY (`conversation`) REFERENCES `shared_conversation`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `group_line` (
	`conversation` text NOT NULL,
	`id` text NOT NULL,
	`after` integer NOT NULL,
	`kind` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`bot_id` text,
	`text` text DEFAULT '' NOT NULL,
	`people` text,
	`told` integer DEFAULT true NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `group_line_pk` PRIMARY KEY(`conversation`, `id`),
	CONSTRAINT `fk_group_line_conversation_shared_conversation_id_fk` FOREIGN KEY (`conversation`) REFERENCES `shared_conversation`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `group_message` ADD `people` text;--> statement-breakpoint
ALTER TABLE `group_message` ADD `before` text;--> statement-breakpoint
CREATE INDEX `group_line_after_idx` ON `group_line` (`conversation`,`after`);
CREATE TABLE `bot_conversation` (
	`bot_id` text NOT NULL,
	`session` text NOT NULL,
	`user_id` text NOT NULL,
	`main` integer NOT NULL,
	`title` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `bot_conversation_pk` PRIMARY KEY(`bot_id`, `session`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bot_conversation_main_idx` ON `bot_conversation` (`bot_id`,`user_id`) WHERE "bot_conversation"."main" = 1;--> statement-breakpoint
CREATE INDEX `bot_conversation_user_idx` ON `bot_conversation` (`user_id`,`bot_id`);
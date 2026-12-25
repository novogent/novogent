CREATE TABLE `quiet_topic` (
	`bot_id` text NOT NULL,
	`topic` text NOT NULL,
	`archived_at` integer,
	`back_at` integer,
	CONSTRAINT `quiet_topic_pk` PRIMARY KEY(`bot_id`, `topic`)
);
--> statement-breakpoint
CREATE TABLE `reply_without` (
	`bot_id` text NOT NULL,
	`topic` text,
	`row_id` integer NOT NULL,
	`parts` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `reply_without_pk` PRIMARY KEY(`bot_id`, `row_id`)
);
--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `suggest_next` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `reply_without_chat_idx` ON `reply_without` (`bot_id`,`topic`);
CREATE TABLE `routine_rhythm` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`run_at` integer NOT NULL,
	`unread` integer DEFAULT 0 NOT NULL,
	`since` integer,
	`to_skip` integer DEFAULT 0 NOT NULL,
	`skipped` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `routine_rhythm_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);
--> statement-breakpoint
ALTER TABLE `routine_setting` ADD `group_id` text;--> statement-breakpoint
ALTER TABLE `routine_setting` ADD `group_seen_at` integer;--> statement-breakpoint
ALTER TABLE `routine_setting` ADD `group_miss` text;
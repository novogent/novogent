CREATE TABLE `card_change` (
	`id` text PRIMARY KEY,
	`card_id` text NOT NULL,
	`by_kind` text NOT NULL,
	`by_id` text,
	`by_name` text NOT NULL,
	`before` text NOT NULL,
	`after` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `card_pulse` (
	`card_id` text PRIMARY KEY,
	`heard_at` integer NOT NULL,
	`progress_at` integer,
	`tool` text,
	`call` text,
	`call_at` integer,
	`read_through` integer,
	`asked_attempt` integer,
	`quiet_since` integer,
	`looker_bot_id` text
);
--> statement-breakpoint
ALTER TABLE `bot_action` ADD `card` text;--> statement-breakpoint
CREATE INDEX `bot_action_card_idx` ON `bot_action` (`card`,`at`);--> statement-breakpoint
CREATE INDEX `card_change_card_idx` ON `card_change` (`card_id`,`at`);
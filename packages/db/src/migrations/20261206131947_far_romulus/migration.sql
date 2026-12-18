CREATE TABLE `bot_action` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`tool` text NOT NULL,
	`outcome` text NOT NULL,
	`summary` text NOT NULL,
	`duration_ms` integer NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bot_action_bot_idx` ON `bot_action` (`bot_id`,`at`);--> statement-breakpoint
CREATE INDEX `bot_action_at_idx` ON `bot_action` (`at`);
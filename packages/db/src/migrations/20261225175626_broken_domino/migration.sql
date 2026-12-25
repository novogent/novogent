CREATE TABLE `card_check` (
	`card_id` text PRIMARY KEY,
	`checker_bot_id` text NOT NULL,
	`maker_bot_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `card_verdict` (
	`id` text PRIMARY KEY,
	`card_id` text NOT NULL,
	`maker_bot_id` text,
	`by_kind` text NOT NULL,
	`by_id` text,
	`round` integer NOT NULL,
	`passed` integer NOT NULL,
	`lines` text NOT NULL,
	`left` text,
	`restarted` text,
	`undone_at` integer,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `card_verdict_card_idx` ON `card_verdict` (`card_id`,`at`);--> statement-breakpoint
CREATE INDEX `card_verdict_maker_idx` ON `card_verdict` (`maker_bot_id`,`at`);
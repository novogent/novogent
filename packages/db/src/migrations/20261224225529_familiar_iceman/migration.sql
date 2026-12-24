CREATE TABLE `bot_departure` (
	`bot_id` text PRIMARY KEY,
	`installation_id` text NOT NULL,
	`profile` text NOT NULL,
	`name` text NOT NULL,
	`lead` text,
	`successor` text,
	`asked_by` text,
	`routines` text NOT NULL,
	`moved_to` text NOT NULL,
	`card_id` text,
	`left_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`settled_at` integer
);
--> statement-breakpoint
CREATE INDEX `bot_departure_settled_idx` ON `bot_departure` (`settled_at`);
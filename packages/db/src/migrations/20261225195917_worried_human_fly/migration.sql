CREATE TABLE `never_rule` (
	`id` text PRIMARY KEY,
	`bots` text,
	`what` text NOT NULL,
	`connection` text,
	`tool` text,
	`recipients` text NOT NULL,
	`addresses` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`created_by` text
);
--> statement-breakpoint
ALTER TABLE `repair` ADD `ends_at` integer;
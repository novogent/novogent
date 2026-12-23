CREATE TABLE `onboarding` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`purpose` text,
	`settled` text NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`ended` text,
	`ended_at` integer,
	`updated_by` text
);
--> statement-breakpoint
ALTER TABLE `invitation` ADD `introduction` text;
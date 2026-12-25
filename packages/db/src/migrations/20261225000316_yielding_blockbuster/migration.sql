CREATE TABLE `dataset` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`about` text NOT NULL,
	`file` text,
	`app` text,
	`source` text NOT NULL,
	`keeper` text NOT NULL,
	`valid_hours` integer,
	`wakes` integer DEFAULT false NOT NULL,
	`archived_at` integer,
	`checked_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`seen_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`asks` integer DEFAULT 0 NOT NULL,
	`card_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dataset_archived_at_idx` ON `dataset` (`archived_at`);
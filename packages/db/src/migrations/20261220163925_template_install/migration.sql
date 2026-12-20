CREATE TABLE `template_install` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`template` text NOT NULL,
	`version` text NOT NULL,
	`subject` text,
	`done` text DEFAULT '[]' NOT NULL,
	`problems` text DEFAULT '[]' NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`applied_at` integer
);
--> statement-breakpoint
CREATE INDEX `template_install_kind_idx` ON `template_install` (`kind`,`created_at`);
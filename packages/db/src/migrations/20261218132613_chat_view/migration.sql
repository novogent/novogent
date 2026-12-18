CREATE TABLE `chat_view` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`removed` integer DEFAULT false NOT NULL,
	`title` text NOT NULL,
	`use` text NOT NULL,
	`template` text NOT NULL,
	`schema` text NOT NULL,
	`sample` text,
	`actor_kind` text NOT NULL,
	`actor_id` text
);
--> statement-breakpoint
CREATE INDEX `chat_view_name_at_idx` ON `chat_view` (`name`,`at`);
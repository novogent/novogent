CREATE TABLE `board_route` (
	`id` text PRIMARY KEY,
	`installation_id` text NOT NULL,
	`card_id` text NOT NULL,
	`previous` text DEFAULT '[]' NOT NULL,
	`handoff` text,
	`revision` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `channel_owner` (
	`digest` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`platform` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `app_version` ADD `source_installation_id` text NOT NULL;--> statement-breakpoint
ALTER TABLE `app_version` ADD `backend_installation_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `board_route_card_idx` ON `board_route` (`installation_id`,`card_id`);
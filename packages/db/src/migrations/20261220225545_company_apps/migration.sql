CREATE TABLE `app_file` (
	`hash` text PRIMARY KEY,
	`size` integer NOT NULL,
	`bytes` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_problem` (
	`version` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`message` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`first_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`last_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `app_problem_pk` PRIMARY KEY(`version`, `key`)
);
--> statement-breakpoint
CREATE TABLE `app_record` (
	`app` text NOT NULL,
	`collection` text NOT NULL,
	`id` text NOT NULL,
	`data` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	CONSTRAINT `app_record_pk` PRIMARY KEY(`app`, `collection`, `id`)
);
--> statement-breakpoint
CREATE TABLE `app_version` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`removed` integer DEFAULT false NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`icon` text NOT NULL,
	`bot` text NOT NULL,
	`folder` text NOT NULL,
	`actions` text DEFAULT '[]' NOT NULL,
	`network` text DEFAULT '[]' NOT NULL,
	`collections` text DEFAULT '{}' NOT NULL,
	`files` text NOT NULL,
	`problems` text DEFAULT '[]' NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text
);
--> statement-breakpoint
CREATE INDEX `app_record_collection_at_idx` ON `app_record` (`app`,`collection`,`at`);--> statement-breakpoint
CREATE INDEX `app_version_name_at_idx` ON `app_version` (`name`,`at`);
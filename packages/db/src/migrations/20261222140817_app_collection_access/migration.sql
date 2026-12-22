CREATE TABLE `app_upload` (
	`id` text PRIMARY KEY,
	`app` text NOT NULL,
	`collection` text NOT NULL,
	`access` text DEFAULT 'shared' NOT NULL,
	`person_id` text DEFAULT '' NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`size` integer NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`removed_at` integer,
	`bytes` blob NOT NULL
);
--> statement-breakpoint
ALTER TABLE `app_record` ADD `access` text DEFAULT 'shared' NOT NULL;--> statement-breakpoint
ALTER TABLE `app_record` ADD `person_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_app_record` (
	`app` text NOT NULL,
	`collection` text NOT NULL,
	`access` text DEFAULT 'shared' NOT NULL,
	`person_id` text DEFAULT '' NOT NULL,
	`id` text NOT NULL,
	`data` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	CONSTRAINT `app_record_pk` PRIMARY KEY(`app`, `collection`, `access`, `person_id`, `id`)
);
--> statement-breakpoint
INSERT INTO `__new_app_record`(`app`, `collection`, `id`, `data`, `revision`, `created_at`, `at`, `actor_kind`, `actor_id`) SELECT `app`, `collection`, `id`, `data`, `revision`, `created_at`, `at`, `actor_kind`, `actor_id` FROM `app_record`;--> statement-breakpoint
DROP TABLE `app_record`;--> statement-breakpoint
ALTER TABLE `__new_app_record` RENAME TO `app_record`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `app_record_collection_at_idx` ON `app_record` (`app`,`collection`,`at`);--> statement-breakpoint
CREATE INDEX `app_upload_place_idx` ON `app_upload` (`app`,`collection`,`id`);
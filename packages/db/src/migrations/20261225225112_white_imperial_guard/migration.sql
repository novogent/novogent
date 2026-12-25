CREATE TABLE `file_content` (
	`hash` text PRIMARY KEY,
	`size` integer NOT NULL,
	`bytes` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `file_version` (
	`id` text PRIMARY KEY,
	`file_id` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`row_id` integer,
	`size` integer NOT NULL,
	`hash` text,
	`from_at` integer,
	`used_by` text,
	CONSTRAINT `fk_file_version_file_id_handed_file_id_fk` FOREIGN KEY (`file_id`) REFERENCES `handed_file`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_file_version_used_by_user_id_fk` FOREIGN KEY (`used_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `file_version_space` (
	`id` text PRIMARY KEY,
	`bytes` integer NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text,
	CONSTRAINT `fk_file_version_space_updated_by_user_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `handed_file` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`topic` text DEFAULT '' NOT NULL,
	`path` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`last_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `file_version_file_idx` ON `file_version` (`file_id`,`at`);--> statement-breakpoint
CREATE INDEX `file_version_hash_idx` ON `file_version` (`hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `handed_file_place_idx` ON `handed_file` (`bot_id`,`topic`,`path`);
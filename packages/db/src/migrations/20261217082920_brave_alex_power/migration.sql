CREATE TABLE `file_restore` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`topic` text,
	`checkpoint` text NOT NULL,
	`checkpoint_at` integer NOT NULL,
	`file` text,
	`restored_by` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_file_restore_restored_by_user_id_fk` FOREIGN KEY (`restored_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
ALTER TABLE `operating_policy` ADD `file_snapshots` integer DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX `file_restore_chat_idx` ON `file_restore` (`bot_id`,`topic`,`at`);
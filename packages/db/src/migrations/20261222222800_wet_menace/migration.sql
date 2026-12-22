CREATE TABLE `messaging_account` (
	`bot_id` text NOT NULL,
	`platform` text NOT NULL,
	`account_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `messaging_account_pk` PRIMARY KEY(`bot_id`, `platform`, `account_id`),
	CONSTRAINT `fk_messaging_account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `work_authority` ADD `outside` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `messaging_account_user_idx` ON `messaging_account` (`user_id`);
CREATE TABLE `primary_bot` (
	`user_id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	CONSTRAINT `fk_primary_bot_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `invitation` ADD `bots` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `invitation` ADD `primary_bot` text;
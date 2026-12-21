CREATE TABLE `bot_access` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`can_message` integer DEFAULT false NOT NULL,
	`can_share` integer DEFAULT false NOT NULL,
	`can_assign` integer DEFAULT false NOT NULL,
	`can_manage` integer DEFAULT false NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `bot_access_pk` PRIMARY KEY(`user_id`, `bot_id`),
	CONSTRAINT `fk_bot_access_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `bot_access_bot_idx` ON `bot_access` (`bot_id`);
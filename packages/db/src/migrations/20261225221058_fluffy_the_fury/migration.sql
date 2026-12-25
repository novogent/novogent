CREATE TABLE `channel_reader` (
	`bot_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `channel_reader_pk` PRIMARY KEY(`bot_id`, `user_id`),
	CONSTRAINT `fk_channel_reader_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `channel_reader_user_idx` ON `channel_reader` (`user_id`);
CREATE TABLE `put_off` (
	`user_id` text NOT NULL,
	`item` text NOT NULL,
	`until` integer NOT NULL,
	`mark` text DEFAULT '' NOT NULL,
	`since` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`told_at` integer,
	CONSTRAINT `put_off_pk` PRIMARY KEY(`user_id`, `item`),
	CONSTRAINT `fk_put_off_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `bot_card` ADD `why` text;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `sources` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `replies` text DEFAULT '[]' NOT NULL;
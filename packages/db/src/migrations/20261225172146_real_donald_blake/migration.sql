CREATE TABLE `backup_reply` (
	`bot_id` text NOT NULL,
	`topic` text,
	`row_id` integer NOT NULL,
	`model` text NOT NULL,
	`usual` text NOT NULL,
	`reason` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `backup_reply_pk` PRIMARY KEY(`bot_id`, `row_id`)
);
--> statement-breakpoint
CREATE TABLE `carry_on` (
	`chat` text PRIMARY KEY,
	`id` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`user_id` text NOT NULL,
	`state` text DEFAULT 'working' NOT NULL,
	`reason` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`moved_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`due_at` integer,
	`step` text,
	`cut` text,
	CONSTRAINT `fk_carry_on_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `backup_reply_chat_idx` ON `backup_reply` (`bot_id`,`topic`);
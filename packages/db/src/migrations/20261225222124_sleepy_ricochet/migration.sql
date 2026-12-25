CREATE TABLE `learned_writing` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`question` text,
	`text` text NOT NULL,
	`times` integer DEFAULT 1 NOT NULL,
	`kept` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_learned_writing_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `sent_mail_learning` (
	`user_id` text PRIMARY KEY,
	`state` text NOT NULL,
	`bot_id` text,
	`account_id` text,
	`mailbox` text,
	`scope` text,
	`threads` text DEFAULT '[]' NOT NULL,
	`more` integer DEFAULT false NOT NULL,
	`trouble` text,
	`job` text,
	`started_at` integer,
	`allowed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_sent_mail_learning_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `learned_writing_user_idx` ON `learned_writing` (`user_id`,`created_at`);
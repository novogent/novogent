CREATE TABLE `bot_mail` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`uid_validity` integer NOT NULL,
	`uid` integer NOT NULL,
	`message_id` text,
	`thread` text NOT NULL,
	`sender` text NOT NULL,
	`sender_name` text,
	`subject` text NOT NULL,
	`user_id` text,
	`state` text NOT NULL,
	`reason` text,
	`failure` text,
	`topic` text,
	`delivery` text,
	`given` text,
	`seen_at` integer,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_bot_mail_bot_id_bot_mailbox_bot_id_fk` FOREIGN KEY (`bot_id`) REFERENCES `bot_mailbox`(`bot_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_bot_mail_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `bot_mailbox` (
	`bot_id` text PRIMARY KEY,
	`address` text NOT NULL UNIQUE,
	`mailbox` text NOT NULL,
	`receiver` text NOT NULL,
	`uid_validity` integer,
	`last_uid` integer,
	`looked_at` integer,
	`trouble` text,
	`set_up_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_bot_mailbox_set_up_by_user_id_fk` FOREIGN KEY (`set_up_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `person_mail` (
	`user_id` text NOT NULL,
	`address` text NOT NULL,
	`key_digest` text,
	`sent_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`confirmed_at` integer,
	CONSTRAINT `person_mail_pk` PRIMARY KEY(`user_id`, `address`),
	CONSTRAINT `fk_person_mail_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bot_mail_uid_idx` ON `bot_mail` (`bot_id`,`uid_validity`,`uid`);--> statement-breakpoint
CREATE UNIQUE INDEX `bot_mail_delivery_idx` ON `bot_mail` (`delivery`);--> statement-breakpoint
CREATE INDEX `bot_mail_state_idx` ON `bot_mail` (`bot_id`,`state`,`at`);--> statement-breakpoint
CREATE INDEX `bot_mail_user_idx` ON `bot_mail` (`user_id`,`at`);--> statement-breakpoint
CREATE UNIQUE INDEX `person_mail_confirmed_idx` ON `person_mail` (`address`) WHERE "person_mail"."confirmed_at" is not null;--> statement-breakpoint
CREATE INDEX `person_mail_key_idx` ON `person_mail` (`key_digest`);
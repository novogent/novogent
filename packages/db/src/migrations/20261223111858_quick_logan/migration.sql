CREATE TABLE `notification_call_bot` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`may` integer DEFAULT true NOT NULL,
	`own` integer DEFAULT false NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `notification_call_bot_pk` PRIMARY KEY(`user_id`, `bot_id`),
	CONSTRAINT `fk_notification_call_bot_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_own_call` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`matter` text NOT NULL,
	`rang_on` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `notification_own_call_pk` PRIMARY KEY(`user_id`, `bot_id`, `matter`),
	CONSTRAINT `fk_notification_own_call_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `calls` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_asked` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_waiting` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_wait_minutes` integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_stopped` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_own` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_setting` ADD `call_own_quiet` integer DEFAULT false NOT NULL;
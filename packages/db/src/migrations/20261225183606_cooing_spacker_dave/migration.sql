CREATE TABLE `lesson` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`sources` text NOT NULL,
	`note` text,
	`keep_recording` integer DEFAULT false NOT NULL,
	`left_out` text DEFAULT '[]' NOT NULL,
	`questions` text DEFAULT '[]' NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	CONSTRAINT `fk_lesson_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `lesson_item` (
	`id` text PRIMARY KEY,
	`lesson_id` text NOT NULL,
	`kind` text NOT NULL,
	`target` text,
	`rule` text,
	`source` integer NOT NULL,
	`place` text,
	`quote` text,
	`changed` integer DEFAULT false NOT NULL,
	`changes` text DEFAULT '[]' NOT NULL,
	`state` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `fk_lesson_item_lesson_id_lesson_id_fk` FOREIGN KEY (`lesson_id`) REFERENCES `lesson`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `lesson_user_bot_idx` ON `lesson` (`user_id`,`bot_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `lesson_item_lesson_idx` ON `lesson_item` (`lesson_id`);--> statement-breakpoint
CREATE INDEX `lesson_item_target_idx` ON `lesson_item` (`kind`,`target`);
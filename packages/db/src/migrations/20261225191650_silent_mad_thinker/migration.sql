CREATE TABLE `card_choice` (
	`id` text PRIMARY KEY,
	`card_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`comment_at` integer NOT NULL,
	`choices` text NOT NULL,
	`pressed` integer,
	`pressed_by` text,
	`pressed_at` integer,
	`undo` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_card_choice_pressed_by_user_id_fk` FOREIGN KEY (`pressed_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `plan_part` (
	`card_id` text PRIMARY KEY,
	`plan_id` text NOT NULL,
	`number` integer NOT NULL,
	`step` text,
	`held` text,
	CONSTRAINT `fk_plan_part_plan_id_work_plan_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `work_plan`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `work_kind` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`project_id` text,
	`steps` text NOT NULL,
	`archived_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_plan` (
	`id` text PRIMARY KEY,
	`key` text UNIQUE,
	`title` text NOT NULL,
	`bot_id` text,
	`topic` text,
	`user_id` text,
	`kind_id` text,
	`told` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_work_plan_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `card_choice_card_idx` ON `card_choice` (`card_id`);--> statement-breakpoint
CREATE INDEX `plan_part_plan_idx` ON `plan_part` (`plan_id`,`number`);--> statement-breakpoint
CREATE INDEX `work_plan_bot_idx` ON `work_plan` (`bot_id`,`title`,`created_at`);
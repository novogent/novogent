CREATE TABLE `meeting_note` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`language` text NOT NULL,
	`running` integer,
	`state` text NOT NULL,
	`reason` text,
	`started_at` integer NOT NULL,
	`notice_at` integer,
	`ended_at` integer,
	`notes` text DEFAULT 'none' NOT NULL,
	`trouble` text,
	`job` text,
	`job_at` integer,
	`summary` text DEFAULT '' NOT NULL,
	`decisions` text DEFAULT '[]' NOT NULL,
	`tasks` text DEFAULT '[]' NOT NULL,
	`seen_at` integer,
	CONSTRAINT `fk_meeting_note_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `meeting_words` (
	`meeting_id` text PRIMARY KEY,
	`words` text NOT NULL,
	`forget_at` integer NOT NULL,
	CONSTRAINT `fk_meeting_words_meeting_id_meeting_note_id_fk` FOREIGN KEY (`meeting_id`) REFERENCES `meeting_note`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meeting_note_running_idx` ON `meeting_note` (`running`);--> statement-breakpoint
CREATE INDEX `meeting_note_user_idx` ON `meeting_note` (`user_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `meeting_words_forget_idx` ON `meeting_words` (`forget_at`);
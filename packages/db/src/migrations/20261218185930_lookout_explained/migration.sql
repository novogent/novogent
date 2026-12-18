PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_lookout_note` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`tag` text NOT NULL,
	`learn` text NOT NULL,
	`title` text NOT NULL,
	`explanation` text NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`passed` integer DEFAULT 0 NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`answered_at` integer,
	CONSTRAINT `fk_lookout_note_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_lookout_note`(`id`, `user_id`, `bot_id`, `topic`, `tag`, `learn`, `title`, `explanation`, `state`, `passed`, `at`, `answered_at`) SELECT `id`, `user_id`, `bot_id`, `topic`, `tag`, `learn`, `title`, `explanation`, `state`, `passed`, `at`, `answered_at` FROM `lookout_note`;--> statement-breakpoint
DROP TABLE `lookout_note`;--> statement-breakpoint
ALTER TABLE `__new_lookout_note` RENAME TO `lookout_note`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `lookout_note_user_at_idx` ON `lookout_note` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `lookout_note_chat_idx` ON `lookout_note` (`user_id`,`bot_id`,`topic`,`state`);
CREATE TABLE `lookout_note` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`tag` text NOT NULL,
	`learn` text NOT NULL,
	`title` text,
	`explanation` text,
	`state` text DEFAULT 'open' NOT NULL,
	`passed` integer DEFAULT 0 NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`answered_at` integer,
	CONSTRAINT `fk_lookout_note_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `lookout` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `lookout_note_user_at_idx` ON `lookout_note` (`user_id`,`at`);--> statement-breakpoint
CREATE INDEX `lookout_note_chat_idx` ON `lookout_note` (`user_id`,`bot_id`,`topic`,`state`);
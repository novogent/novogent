CREATE TABLE `chat_draft` (
	`user_id` text NOT NULL,
	`chat` text NOT NULL,
	`text` text NOT NULL,
	`saved_at` integer NOT NULL,
	CONSTRAINT `chat_draft_pk` PRIMARY KEY(`user_id`, `chat`),
	CONSTRAINT `fk_chat_draft_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `speech_words` (
	`user_id` text PRIMARY KEY,
	`words` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_speech_words_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);

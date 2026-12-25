CREATE TABLE `colleague_answer` (
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	`state` text DEFAULT 'waiting' NOT NULL,
	`bot_id` text,
	`topic` text,
	`text` text,
	`settled_at` integer,
	CONSTRAINT `colleague_answer_pk` PRIMARY KEY(`request_id`, `user_id`),
	CONSTRAINT `fk_colleague_answer_request_id_colleague_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `colleague_request`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_colleague_answer_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `colleague_request` (
	`id` text PRIMARY KEY,
	`author_id` text NOT NULL,
	`bot_id` text,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`due_at` integer NOT NULL,
	`remind_at` integer,
	`told_at` integer,
	`withdrawn_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_colleague_request_author_id_user_id_fk` FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `colleague_answer_user_idx` ON `colleague_answer` (`user_id`);--> statement-breakpoint
CREATE INDEX `colleague_request_author_idx` ON `colleague_request` (`author_id`);
CREATE TABLE `group_message` (
	`conversation` text NOT NULL,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	CONSTRAINT `group_message_pk` PRIMARY KEY(`conversation`, `event_id`),
	CONSTRAINT `fk_group_message_conversation_shared_conversation_id_fk` FOREIGN KEY (`conversation`) REFERENCES `shared_conversation`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `shared_conversation` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shared_conversation_bot` (
	`conversation` text NOT NULL,
	`bot_id` text NOT NULL,
	CONSTRAINT `shared_conversation_bot_pk` PRIMARY KEY(`conversation`, `bot_id`),
	CONSTRAINT `fk_shared_conversation_bot_conversation_shared_conversation_id_fk` FOREIGN KEY (`conversation`) REFERENCES `shared_conversation`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `shared_conversation_person` (
	`conversation` text NOT NULL,
	`user_id` text NOT NULL,
	`ended_at` integer,
	`ended_by` text,
	CONSTRAINT `shared_conversation_person_pk` PRIMARY KEY(`conversation`, `user_id`),
	CONSTRAINT `fk_shared_conversation_person_conversation_shared_conversation_id_fk` FOREIGN KEY (`conversation`) REFERENCES `shared_conversation`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `shared_conversation_bot_idx` ON `shared_conversation_bot` (`bot_id`);--> statement-breakpoint
CREATE INDEX `shared_conversation_person_idx` ON `shared_conversation_person` (`user_id`);
CREATE TABLE `bring_over_draft` (
	`user_id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`lines` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `fk_bring_over_draft_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `memory_end` (
	`memory` text NOT NULL,
	`fact_id` text NOT NULL,
	`until` text NOT NULL,
	`guessed` integer DEFAULT false NOT NULL,
	`asks` integer DEFAULT false NOT NULL,
	CONSTRAINT `memory_end_pk` PRIMARY KEY(`memory`, `fact_id`)
);
--> statement-breakpoint
CREATE TABLE `memory_trace` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`bot_id` text NOT NULL,
	`topic` text,
	`room` text,
	`facts` text DEFAULT '[]' NOT NULL,
	`entry_id` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `memory_end_until_idx` ON `memory_end` (`until`);--> statement-breakpoint
CREATE INDEX `memory_trace_chat_idx` ON `memory_trace` (`bot_id`,`topic`,`at`);--> statement-breakpoint
CREATE INDEX `memory_trace_room_idx` ON `memory_trace` (`room`,`at`);
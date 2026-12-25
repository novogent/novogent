CREATE TABLE `memory_share` (
	`id` text PRIMARY KEY,
	`memory` text NOT NULL,
	`user_id` text NOT NULL,
	`text` text,
	`until` text,
	`replaces_id` text,
	`replaces_text` text,
	`state` text NOT NULL,
	`change` text,
	`created_at` integer NOT NULL,
	`seen_at` integer,
	CONSTRAINT `fk_memory_share_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `memory_share_memory_idx` ON `memory_share` (`memory`,`created_at`);
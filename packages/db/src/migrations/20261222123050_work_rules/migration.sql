CREATE TABLE `work_rule` (
	`id` text PRIMARY KEY,
	`scope` text NOT NULL,
	`team` text,
	`user_id` text,
	`current` text,
	`seen` text,
	`waits_for` text,
	`updated_by` text,
	`via_bot` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_work_rule_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_work_rule_updated_by_user_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `work_rule_scope_idx` ON `work_rule` (`scope`,`team`);--> statement-breakpoint
CREATE INDEX `work_rule_user_idx` ON `work_rule` (`user_id`);
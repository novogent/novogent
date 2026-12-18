CREATE TABLE `memory_space` (
	`id` text PRIMARY KEY,
	`service_id` text NOT NULL,
	`kind` text NOT NULL,
	`workspace` text NOT NULL,
	`key` text NOT NULL,
	`label` text,
	`added_by` text,
	`added_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_memory_space_service_id_memory_service_id_fk` FOREIGN KEY (`service_id`) REFERENCES `memory_service`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_memory_space_added_by_user_id_fk` FOREIGN KEY (`added_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX `memory_space_service_kind_idx` ON `memory_space` (`service_id`,`kind`);--> statement-breakpoint
CREATE UNIQUE INDEX `memory_space_service_workspace_idx` ON `memory_space` (`service_id`,`workspace`);--> statement-breakpoint
ALTER TABLE `memory_service` DROP COLUMN `key`;--> statement-breakpoint
ALTER TABLE `memory_service` DROP COLUMN `workspace`;
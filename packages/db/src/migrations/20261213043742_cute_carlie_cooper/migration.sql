ALTER TABLE `audit_entry` ADD `part_of` text;--> statement-breakpoint
ALTER TABLE `memory_service` ADD `team_learning` text DEFAULT 'nearest' NOT NULL;--> statement-breakpoint
CREATE INDEX `audit_entry_part_of_idx` ON `audit_entry` (`part_of`);
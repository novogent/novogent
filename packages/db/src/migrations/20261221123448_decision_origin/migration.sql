ALTER TABLE `decision` ADD `topic` text;--> statement-breakpoint
ALTER TABLE `decision` ADD `source_event` text;--> statement-breakpoint
CREATE UNIQUE INDEX `decision_source_idx` ON `decision` (`bot_id`,`source_event`);
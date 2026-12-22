ALTER TABLE `decision` ADD `reminded_at` integer;--> statement-breakpoint
ALTER TABLE `work_rule` ADD `bot_id` text;--> statement-breakpoint
CREATE INDEX `work_rule_bot_idx` ON `work_rule` (`bot_id`);
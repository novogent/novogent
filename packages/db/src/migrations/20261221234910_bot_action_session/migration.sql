ALTER TABLE `bot_action` ADD `session` text;--> statement-breakpoint
ALTER TABLE `bot_action` ADD `unattended` integer DEFAULT false NOT NULL;
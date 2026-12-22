ALTER TABLE `app_version` ADD `publisher_id` text REFERENCES user(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `app_version` ADD `publisher_unattended` integer DEFAULT false NOT NULL;
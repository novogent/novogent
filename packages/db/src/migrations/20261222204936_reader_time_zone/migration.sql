ALTER TABLE `user_appearance` ADD `time_zone` text;--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `device_time_zone` text;--> statement-breakpoint
ALTER TABLE `notification_setting` DROP COLUMN `time_zone`;
CREATE TABLE `notification_progress` (
	`device_id` text PRIMARY KEY,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_notification_progress_device_id_notification_device_id_fk` FOREIGN KEY (`device_id`) REFERENCES `notification_device`(`id`) ON DELETE CASCADE
);

CREATE TABLE `server_setting` (
	`id` text PRIMARY KEY,
	`keep_awake` text DEFAULT 'working' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);

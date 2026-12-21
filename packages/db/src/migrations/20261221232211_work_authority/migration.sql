CREATE TABLE `work_authority` (
	`work` text PRIMARY KEY,
	`user_id` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);

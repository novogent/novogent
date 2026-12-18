CREATE TABLE `routine_setting` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`result` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `routine_setting_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);

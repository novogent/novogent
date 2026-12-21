CREATE TABLE `skill_reader` (
	`bot_id` text NOT NULL,
	`skill` text NOT NULL,
	`use` text NOT NULL,
	CONSTRAINT `skill_reader_pk` PRIMARY KEY(`bot_id`, `skill`)
);

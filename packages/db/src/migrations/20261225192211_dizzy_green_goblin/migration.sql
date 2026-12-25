CREATE TABLE `missed_run` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`name` text NOT NULL,
	`due_at` integer NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `missed_run_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);

CREATE TABLE `ever_look` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `ever_look_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);

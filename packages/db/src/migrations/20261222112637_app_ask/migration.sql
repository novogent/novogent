CREATE TABLE `app_ask_limit` (
	`app` text PRIMARY KEY,
	`person_cents` integer NOT NULL,
	`app_cents` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_ask_usage` (
	`day` text NOT NULL,
	`app` text NOT NULL,
	`user_id` text NOT NULL,
	`bot` text NOT NULL,
	`service` text NOT NULL,
	`model` text NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`reasoning_tokens` integer DEFAULT 0 NOT NULL,
	`cost` real DEFAULT 0 NOT NULL,
	CONSTRAINT `app_ask_usage_pk` PRIMARY KEY(`day`, `app`, `user_id`, `bot`, `service`, `model`)
);
--> statement-breakpoint
ALTER TABLE `app_version` ADD `ask` integer DEFAULT false NOT NULL;
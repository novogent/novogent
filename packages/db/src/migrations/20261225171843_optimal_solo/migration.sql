CREATE TABLE `work_usage` (
	`bot_id` text NOT NULL,
	`session_id` text NOT NULL,
	`kind` text NOT NULL,
	`work_id` text NOT NULL,
	`root` text NOT NULL,
	`helper` integer NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`active_at` integer NOT NULL,
	`model` text NOT NULL,
	`service` text NOT NULL,
	`cost` real NOT NULL,
	`calls` integer NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`cache_read_tokens` integer NOT NULL,
	`reasoning_tokens` integer NOT NULL,
	`included` integer NOT NULL,
	`unpriced` integer NOT NULL,
	CONSTRAINT `work_usage_pk` PRIMARY KEY(`bot_id`, `session_id`)
);
--> statement-breakpoint
CREATE INDEX `work_usage_work_idx` ON `work_usage` (`kind`,`work_id`);--> statement-breakpoint
CREATE INDEX `work_usage_started_idx` ON `work_usage` (`started_at`);--> statement-breakpoint
CREATE INDEX `work_usage_active_idx` ON `work_usage` (`bot_id`,`active_at`);
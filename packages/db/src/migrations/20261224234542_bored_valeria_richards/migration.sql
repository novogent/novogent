CREATE TABLE `routine_report` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`status` text DEFAULT 'clear' NOT NULL,
	`seen_at` integer NOT NULL,
	`kind` text,
	`reviewer` text,
	`card_id` text,
	`opened_at` integer,
	`verdict` text,
	`note` text,
	`corrections` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `routine_report_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);
--> statement-breakpoint
ALTER TABLE `routine_setting` ADD `reports_to` text;
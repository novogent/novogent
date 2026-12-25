CREATE TABLE `unattended_start` (
	`bot_id` text NOT NULL,
	`turn` text NOT NULL,
	`kind` text NOT NULL,
	`work_id` text DEFAULT '' NOT NULL,
	`refused` integer DEFAULT false NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `unattended_start_pk` PRIMARY KEY(`bot_id`, `turn`)
);
--> statement-breakpoint
CREATE TABLE `work_hour` (
	`bot_id` text NOT NULL,
	`hour` integer NOT NULL,
	`kind` text NOT NULL,
	`work_id` text NOT NULL,
	`tokens` integer NOT NULL,
	CONSTRAINT `work_hour_pk` PRIMARY KEY(`bot_id`, `hour`, `kind`, `work_id`)
);
--> statement-breakpoint
CREATE TABLE `work_limit` (
	`id` text PRIMARY KEY,
	`bot_id` text,
	`team` text,
	`amount` integer,
	`period` text DEFAULT 'day' NOT NULL,
	`extra` integer DEFAULT 0 NOT NULL,
	`extra_until` integer,
	`reached_at` integer,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `bot_repeat` (
	`bot_id` text NOT NULL,
	`turn` text NOT NULL,
	`session` text,
	`tool` text NOT NULL,
	`summary` text NOT NULL,
	`tries` integer NOT NULL,
	`refusals` integer NOT NULL,
	`kind` text,
	`work_id` text,
	`told` integer DEFAULT false NOT NULL,
	`closed_at` integer,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `bot_repeat_pk` PRIMARY KEY(`bot_id`, `turn`)
);
--> statement-breakpoint
CREATE TABLE `routine_opening` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`run_id` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `routine_opening_pk` PRIMARY KEY(`bot_id`, `routine_id`, `run_id`)
);
--> statement-breakpoint
CREATE TABLE `routine_worth` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`needed` integer DEFAULT false NOT NULL,
	`by_hand_minutes` integer,
	CONSTRAINT `routine_worth_pk` PRIMARY KEY(`bot_id`, `routine_id`)
);
--> statement-breakpoint
CREATE TABLE `worth_left` (
	`id` text PRIMARY KEY,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plan_price` (
	`service` text PRIMARY KEY,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `tool_charge` (
	`bot_id` text NOT NULL,
	`session` text NOT NULL,
	`day` text NOT NULL,
	`connection` text NOT NULL,
	`tool` text NOT NULL,
	`calls` integer NOT NULL,
	`cost` real NOT NULL,
	CONSTRAINT `tool_charge_pk` PRIMARY KEY(`bot_id`, `session`, `day`, `connection`, `tool`)
);
--> statement-breakpoint
CREATE TABLE `tool_price` (
	`bot_id` text NOT NULL,
	`connection` text NOT NULL,
	`unit` text NOT NULL,
	`credit_usd` real,
	`prices` text NOT NULL,
	`chat_limit` real,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text,
	CONSTRAINT `tool_price_pk` PRIMARY KEY(`bot_id`, `connection`)
);
--> statement-breakpoint
ALTER TABLE `operating_policy` ADD `plans_only` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `bot_action` ADD `repeated` integer;--> statement-breakpoint
ALTER TABLE `work_usage` ADD `cache_write_tokens` integer;--> statement-breakpoint
ALTER TABLE `routine_watch` ADD `quiet` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `routine_watch` ADD `quiet_since` integer;--> statement-breakpoint
CREATE INDEX `unattended_start_at_idx` ON `unattended_start` (`at`);--> statement-breakpoint
CREATE INDEX `work_hour_hour_idx` ON `work_hour` (`hour`);--> statement-breakpoint
CREATE INDEX `bot_repeat_at_idx` ON `bot_repeat` (`at`);--> statement-breakpoint
CREATE INDEX `tool_charge_day_idx` ON `tool_charge` (`day`);
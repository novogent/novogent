CREATE TABLE `bot_initiative` (
	`bot_id` text PRIMARY KEY,
	`advice` text,
	`wishes` text,
	`learned` text,
	`learned_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `send_trust_left` (
	`bot_id` text NOT NULL,
	`way` text NOT NULL,
	`until` integer NOT NULL,
	CONSTRAINT `send_trust_left_pk` PRIMARY KEY(`bot_id`, `way`)
);
--> statement-breakpoint
ALTER TABLE `operating_policy` ADD `check_sends` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `rated_at` integer;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `reason` text;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `reason_note` text;--> statement-breakpoint
ALTER TABLE `bot_card` ADD `quieter` integer DEFAULT false NOT NULL;
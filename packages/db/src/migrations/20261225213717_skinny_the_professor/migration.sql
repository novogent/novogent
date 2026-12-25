CREATE TABLE `quiet_ask` (
	`key` text PRIMARY KEY,
	`about_id` text,
	`bot_id` text,
	`card_id` text,
	`closed_at` integer,
	`shown_id` text,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `quiet_ask_about_idx` ON `quiet_ask` (`about_id`,`at`);--> statement-breakpoint
CREATE INDEX `quiet_ask_card_idx` ON `quiet_ask` (`card_id`);
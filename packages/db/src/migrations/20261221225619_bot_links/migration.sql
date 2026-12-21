CREATE TABLE `bot_link` (
	`from_bot` text NOT NULL,
	`to_bot` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `bot_link_pk` PRIMARY KEY(`from_bot`, `to_bot`),
	CONSTRAINT "bot_link_two_bots" CHECK("from_bot" <> "to_bot")
);
--> statement-breakpoint
CREATE INDEX `bot_link_to_idx` ON `bot_link` (`to_bot`);
CREATE TABLE `company_pause_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`paused` integer NOT NULL,
	`actor_kind` text NOT NULL,
	`actor_id` text,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);

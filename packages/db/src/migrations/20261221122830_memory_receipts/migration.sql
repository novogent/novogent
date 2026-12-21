CREATE TABLE `memory_receipt` (
	`digest` text PRIMARY KEY,
	`applied` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `memory_service` ADD `keeper_profile` text;
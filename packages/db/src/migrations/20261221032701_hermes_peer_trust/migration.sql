CREATE TABLE `hermes_peer` (
	`installation_id` text PRIMARY KEY,
	`label` text NOT NULL,
	`address` text NOT NULL,
	`version` text NOT NULL,
	`credential_digest` text,
	`paused` integer DEFAULT false NOT NULL,
	`admitted_at` integer,
	`last_seen_at` integer NOT NULL,
	CONSTRAINT `fk_hermes_peer_installation_id_hermes_installation_id_fk` FOREIGN KEY (`installation_id`) REFERENCES `hermes_installation`(`id`)
);
--> statement-breakpoint
CREATE TABLE `hermes_trust_event` (
	`id` text PRIMARY KEY,
	`installation_id` text,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_hermes_trust_event_installation_id_hermes_installation_id_fk` FOREIGN KEY (`installation_id`) REFERENCES `hermes_installation`(`id`)
);
--> statement-breakpoint
CREATE INDEX `hermes_trust_history_idx` ON `hermes_trust_event` (`installation_id`,`at`);
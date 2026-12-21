CREATE TABLE `bot_binding` (
	`id` text PRIMARY KEY,
	`bot_id` text NOT NULL,
	`installation_id` text NOT NULL,
	`profile` text NOT NULL,
	`proof` text NOT NULL,
	`is_main` integer NOT NULL,
	`bound_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`retired_at` integer,
	CONSTRAINT `fk_bot_binding_installation_id_hermes_installation_id_fk` FOREIGN KEY (`installation_id`) REFERENCES `hermes_installation`(`id`)
);
--> statement-breakpoint
CREATE TABLE `hermes_installation` (
	`id` text PRIMARY KEY,
	`identity` text NOT NULL,
	`is_primary` integer NOT NULL,
	`enrolled_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE INDEX `bot_binding_installation_idx` ON `bot_binding` (`installation_id`);--> statement-breakpoint
CREATE INDEX `bot_binding_history_idx` ON `bot_binding` (`bot_id`,`bound_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `bot_binding_active_bot` ON `bot_binding` (`bot_id`) WHERE "bot_binding"."retired_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `bot_binding_active_profile` ON `bot_binding` (`installation_id`,`profile`) WHERE "bot_binding"."retired_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `bot_binding_active_proof` ON `bot_binding` (`installation_id`,`proof`) WHERE "bot_binding"."retired_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `bot_binding_main` ON `bot_binding` (`is_main`) WHERE "bot_binding"."is_main" = 1 and "bot_binding"."retired_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `hermes_installation_identity` ON `hermes_installation` (`identity`) WHERE "hermes_installation"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `hermes_installation_primary` ON `hermes_installation` (`is_primary`) WHERE "hermes_installation"."is_primary" = 1 and "hermes_installation"."revoked_at" is null;
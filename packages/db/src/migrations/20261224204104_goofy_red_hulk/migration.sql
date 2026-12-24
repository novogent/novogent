CREATE TABLE `person_permission` (
	`user_id` text PRIMARY KEY,
	`can_make_bots` integer DEFAULT false NOT NULL,
	`can_use_files` integer DEFAULT false NOT NULL,
	`can_set_budget` integer DEFAULT false NOT NULL,
	`can_invite` integer DEFAULT false NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_person_permission_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `user` ADD `closed_at` integer;
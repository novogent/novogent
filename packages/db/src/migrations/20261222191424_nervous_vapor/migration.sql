CREATE TABLE `routine_hook_secret` (
	`bot_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`known_by` text NOT NULL,
	CONSTRAINT `routine_hook_secret_pk` PRIMARY KEY(`bot_id`, `routine_id`),
	CONSTRAINT `fk_routine_hook_secret_known_by_user_id_fk` FOREIGN KEY (`known_by`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `routine_hook_secret_known_by_idx` ON `routine_hook_secret` (`known_by`);
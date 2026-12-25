CREATE TABLE `bring_over_kept` (
	`user_id` text PRIMARY KEY,
	`parts` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `fk_bring_over_kept_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);

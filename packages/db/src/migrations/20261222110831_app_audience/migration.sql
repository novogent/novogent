CREATE TABLE `app_access` (
	`app` text PRIMARY KEY,
	`user_id` text,
	`everyone` integer DEFAULT false NOT NULL,
	CONSTRAINT `fk_app_access_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `app_reader` (
	`app` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `app_reader_pk` PRIMARY KEY(`app`, `user_id`),
	CONSTRAINT `fk_app_reader_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `app_reader_user_idx` ON `app_reader` (`user_id`);
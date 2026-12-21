CREATE TABLE `hermes_directory` (
	`installation_id` text PRIMARY KEY,
	`members` text NOT NULL,
	`recorded_at` integer NOT NULL,
	CONSTRAINT `fk_hermes_directory_installation_id_hermes_installation_id_fk` FOREIGN KEY (`installation_id`) REFERENCES `hermes_installation`(`id`)
);

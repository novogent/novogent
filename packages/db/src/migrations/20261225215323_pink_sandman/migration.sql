CREATE TABLE `hosted_account` (
	`installation_id` text NOT NULL,
	`id` text NOT NULL,
	`app` text NOT NULL,
	`name` text,
	`state` text DEFAULT 'ok' NOT NULL,
	`since` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`connected_by` text,
	CONSTRAINT `hosted_account_pk` PRIMARY KEY(`installation_id`, `id`),
	CONSTRAINT `fk_hosted_account_connected_by_user_id_fk` FOREIGN KEY (`connected_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `hosted_read` (
	`installation_id` text PRIMARY KEY,
	`at` integer NOT NULL,
	`empty_since` integer
);

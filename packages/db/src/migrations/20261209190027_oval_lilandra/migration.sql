CREATE TABLE `memory_model` (
	`id` text PRIMARY KEY,
	`key` text NOT NULL,
	`chat_service` text,
	`chat_model` text,
	`embedding_service` text,
	`embedding_model` text,
	`changed_by` text,
	`changed_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_memory_model_changed_by_user_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `memory_usage` (
	`day` text NOT NULL,
	`kind` text NOT NULL,
	`service` text NOT NULL,
	`model` text NOT NULL,
	`calls` integer NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`cache_read_tokens` integer NOT NULL,
	`reasoning_tokens` integer NOT NULL,
	`cost` real NOT NULL,
	CONSTRAINT `memory_usage_pk` PRIMARY KEY(`day`, `kind`, `service`, `model`)
);

ALTER TABLE `goal` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `goal` ADD `target_to` real;--> statement-breakpoint
ALTER TABLE `goal` ADD `due_day` text;--> statement-breakpoint
ALTER TABLE `goal` ADD `rhythm` text DEFAULT 'week' NOT NULL;--> statement-breakpoint
ALTER TABLE `goal` ADD `hand` text;--> statement-breakpoint
ALTER TABLE `goal` ADD `kind_asked_at` integer;
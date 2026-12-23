ALTER TABLE `shared_conversation` ADD `everyone` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shared_conversation_person` ADD `joined_at` integer;--> statement-breakpoint
ALTER TABLE `shared_conversation_person` ADD `added_by` text;
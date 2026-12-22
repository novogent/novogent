CREATE TABLE `topic_icon` (
	`bot_id` text NOT NULL,
	`topic` text NOT NULL,
	`icon` text NOT NULL,
	CONSTRAINT `topic_icon_pk` PRIMARY KEY(`bot_id`, `topic`)
);
--> statement-breakpoint
CREATE TABLE `topic_order` (
	`user_id` text NOT NULL,
	`bot_id` text NOT NULL,
	`topics` text NOT NULL,
	CONSTRAINT `topic_order_pk` PRIMARY KEY(`user_id`, `bot_id`),
	CONSTRAINT `fk_topic_order_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);

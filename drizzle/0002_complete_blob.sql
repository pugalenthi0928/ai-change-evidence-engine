ALTER TABLE `webhook_deliveries` ADD `last_received_at` text;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `attempt_count` integer DEFAULT 1 NOT NULL;
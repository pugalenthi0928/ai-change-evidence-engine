CREATE TABLE `evidence_records` (
	`id` text PRIMARY KEY NOT NULL,
	`release_case_id` text,
	`kind` text NOT NULL,
	`requirement_ids_json` text NOT NULL,
	`label` text NOT NULL,
	`source_system` text NOT NULL,
	`source_ref` text NOT NULL,
	`result` text NOT NULL,
	`status` text NOT NULL,
	`lineage` text NOT NULL,
	`observed_at` text NOT NULL,
	`actor` text,
	`correlation_ids_json` text NOT NULL,
	`detail` text NOT NULL,
	`delivery_id` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`release_case_id`) REFERENCES `release_cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `evidence_release_case_idx` ON `evidence_records` (`release_case_id`);--> statement-breakpoint
CREATE INDEX `evidence_delivery_idx` ON `evidence_records` (`delivery_id`);--> statement-breakpoint
CREATE TABLE `release_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`application` text NOT NULL,
	`environment` text NOT NULL,
	`release_version` text NOT NULL,
	`commit_sha` text NOT NULL,
	`change_ref` text NOT NULL,
	`profile_id` text NOT NULL,
	`occurred_at` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `webhook_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`event_name` text NOT NULL,
	`received_at` text NOT NULL,
	`outcome` text NOT NULL,
	`evidence_id` text
);

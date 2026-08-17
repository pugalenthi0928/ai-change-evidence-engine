CREATE TABLE `evaluation_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`release_case_id` text NOT NULL,
	`profile_id` text NOT NULL,
	`profile_version` text NOT NULL,
	`status` text NOT NULL,
	`results_json` text NOT NULL,
	`evidence_ids_json` text NOT NULL,
	`digest` text NOT NULL,
	`evaluated_at` text NOT NULL,
	FOREIGN KEY (`release_case_id`) REFERENCES `release_cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `snapshot_release_idx` ON `evaluation_snapshots` (`release_case_id`,`evaluated_at`);--> statement-breakpoint
CREATE TABLE `evidence_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`evidence_id` text NOT NULL,
	`namespace` text NOT NULL,
	`value` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`evidence_id`) REFERENCES `evidence_records`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `evidence_key_lookup_idx` ON `evidence_keys` (`namespace`,`value`);--> statement-breakpoint
CREATE INDEX `evidence_key_record_idx` ON `evidence_keys` (`evidence_id`);--> statement-breakpoint
ALTER TABLE `evidence_records` ADD `payload_digest` text;--> statement-breakpoint
ALTER TABLE `evidence_records` ADD `event_action` text;--> statement-breakpoint
ALTER TABLE `evidence_records` ADD `source_repository` text;--> statement-breakpoint
ALTER TABLE `evidence_records` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `evidence_records` ADD `head_sha` text;--> statement-breakpoint
CREATE INDEX `evidence_repository_sha_idx` ON `evidence_records` (`source_repository`,`head_sha`);--> statement-breakpoint
ALTER TABLE `release_cases` ADD `mode` text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `source_repository` text;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `source_pull_request` integer;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `owner` text DEFAULT 'Repository maintainers' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `purpose` text DEFAULT 'Purpose declared in the source pull request.' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `materiality` text DEFAULT 'Materiality requires human classification.' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `review_question` text DEFAULT 'Can the reviewer form a defensible view from the linked source evidence?' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `profile_json` text;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `review_status` text DEFAULT 'human_decision_required' NOT NULL;--> statement-breakpoint
ALTER TABLE `release_cases` ADD `last_evaluated_at` text;--> statement-breakpoint
CREATE INDEX `release_repository_sha_idx` ON `release_cases` (`source_repository`,`commit_sha`);--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `action` text;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `repository` text;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `payload_digest` text;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `signature_verified` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `evidence_ids_json` text;--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `release_case_id` text REFERENCES release_cases(id);--> statement-breakpoint
ALTER TABLE `webhook_deliveries` ADD `processing_ms` integer;

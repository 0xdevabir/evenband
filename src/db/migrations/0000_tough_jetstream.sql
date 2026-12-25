CREATE TABLE `audit_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company_id` text NOT NULL,
	`user_id` text,
	`kind` text NOT NULL,
	`detail` text NOT NULL,
	`at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `audit_events_company` ON `audit_events` (`company_id`,`at`);--> statement-breakpoint
CREATE TABLE `companies` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`country` text NOT NULL,
	`headcount` integer NOT NULL,
	`settings` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `companies_user` ON `companies` (`user_id`);--> statement-breakpoint
CREATE TABLE `datasets` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`label` text NOT NULL,
	`currency` text NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`category_source` text NOT NULL,
	`category_note` text,
	`is_sample` integer DEFAULT false NOT NULL,
	`rows_total` integer NOT NULL,
	`delete_rows_after` text NOT NULL,
	`rows_deleted_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `datasets_company` ON `datasets` (`company_id`);--> statement-breakpoint
CREATE TABLE `flag_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`dataset_id` text NOT NULL,
	`category_key` text NOT NULL,
	`factors` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`reps_view` text,
	`reps_date` text,
	`ready_at` text,
	`remedy_note` text,
	`remedy_due` text,
	`remedied_at` text,
	`remedied_note` text,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `flag_reviews_category` ON `flag_reviews` (`dataset_id`,`category_key`);--> statement-breakpoint
CREATE TABLE `info_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`dataset_id` text,
	`worker_id` text,
	`received_on` text NOT NULL,
	`due_on` text NOT NULL,
	`channel` text NOT NULL,
	`answered_on` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`worker_id`) REFERENCES `workers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `info_requests_company` ON `info_requests` (`company_id`);--> statement-breakpoint
CREATE INDEX `info_requests_worker` ON `info_requests` (`worker_id`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`dataset_id` text NOT NULL,
	`title` text NOT NULL,
	`skills` integer,
	`effort` integer,
	`responsibility` integer,
	`conditions` integer,
	`override_band` integer,
	`override_reason` text,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_title` ON `jobs` (`dataset_id`,`title`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email_hash` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_email` ON `login_attempts` (`email_hash`,`at`);--> statement-breakpoint
CREATE TABLE `scenarios` (
	`id` text PRIMARY KEY NOT NULL,
	`dataset_id` text NOT NULL,
	`category_key` text NOT NULL,
	`name` text NOT NULL,
	`params` text NOT NULL,
	`result` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `scenarios_category` ON `scenarios` (`dataset_id`,`category_key`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`dataset_id` text,
	`title` text NOT NULL,
	`payload` text NOT NULL,
	`confirmed_by` text,
	`confirmed_at` text,
	`submitted_on` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `snapshots_company` ON `snapshots` (`company_id`);--> statement-breakpoint
CREATE INDEX `snapshots_dataset` ON `snapshots` (`dataset_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	`expires_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `workers` (
	`id` text PRIMARY KEY NOT NULL,
	`dataset_id` text NOT NULL,
	`code` text NOT NULL,
	`sex` text NOT NULL,
	`job_id` text NOT NULL,
	`category_override` text,
	`base_cents` integer NOT NULL,
	`var_cents` integer NOT NULL,
	`weekly_hours_h` integer,
	`hours_given_h` integer,
	`unpaid_h` integer DEFAULT 0 NOT NULL,
	`overtime_h` integer DEFAULT 0 NOT NULL,
	`start_date` text,
	`end_date` text,
	`location` text,
	`performance` text,
	FOREIGN KEY (`dataset_id`) REFERENCES `datasets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workers_code` ON `workers` (`dataset_id`,`code`);--> statement-breakpoint
CREATE INDEX `workers_job` ON `workers` (`job_id`);
CREATE TABLE `leads` (
	`id` text PRIMARY KEY NOT NULL,
	`ts` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`company` text,
	`role` text,
	`city` text,
	`program` text NOT NULL,
	`message` text,
	`page` text NOT NULL,
	`locale` text NOT NULL,
	`country` text,
	`deploy_env` text NOT NULL,
	`notified` integer DEFAULT false NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `leads_pending` ON `leads` (`deploy_env`,`notified`,`attempts`);--> statement-breakpoint
CREATE INDEX `leads_by_ts` ON `leads` (`ts`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rate_limits_by_expiry` ON `rate_limits` (`expires_at`);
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
	`ip_hash` text,
	`notified` integer DEFAULT false NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `leads_pending` ON `leads` (`deploy_env`,`notified`,`attempts`);--> statement-breakpoint
CREATE INDEX `leads_by_ip` ON `leads` (`ip_hash`,`ts`);--> statement-breakpoint
CREATE INDEX `leads_by_ts` ON `leads` (`ts`);
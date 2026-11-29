CREATE TABLE `pageviews` (
	`id` text PRIMARY KEY NOT NULL,
	`ts` text NOT NULL,
	`path` text NOT NULL,
	`locale` text NOT NULL,
	`referrer` text,
	`country` text,
	`visitor` text NOT NULL,
	`is_owner` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pageviews_by_ts` ON `pageviews` (`ts`);
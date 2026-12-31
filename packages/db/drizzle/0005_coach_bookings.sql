CREATE TABLE `coach_booking` (
	`id` text PRIMARY KEY NOT NULL,
	`availability_id` text NOT NULL,
	`coach_id` text NOT NULL,
	`member_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`active` integer GENERATED ALWAYS AS (case when status in ('pending', 'confirmed') then 1 end) VIRTUAL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`availability_id`) REFERENCES `coach_availability`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`coach_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `coach_booking_member_created_idx` ON `coach_booking` (`member_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `coach_booking_coach_created_idx` ON `coach_booking` (`coach_id`,`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `coach_booking_active_availability_unique` ON `coach_booking` (`availability_id`,`active`);

CREATE TABLE `coach_profile` (
  `user_id` text PRIMARY KEY NOT NULL REFERENCES `user`(`id`) ON DELETE CASCADE,
  `name` text NOT NULL,
  `description` text NOT NULL,
  `price_per_hour_pence` integer NOT NULL CHECK (`price_per_hour_pence` >= 0),
  `is_visible` integer NOT NULL DEFAULT 1,
  `updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);

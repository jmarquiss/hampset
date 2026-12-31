ALTER TABLE coach_booking ADD COLUMN active integer
  GENERATED ALWAYS AS (case when status in ('pending', 'confirmed') then 1 end) VIRTUAL;
--> statement-breakpoint
DROP INDEX coach_booking_active_availability_unique;
--> statement-breakpoint
CREATE UNIQUE INDEX coach_booking_active_availability_unique ON coach_booking (availability_id, active);

-- Two time-holding bookings can never overlap, whatever the application does.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (tstzrange("starts_at", "ends_at") WITH &&) WHERE ("blocks_calendar");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_time_order" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_capacity_positive" CHECK ("capacity" > 0);

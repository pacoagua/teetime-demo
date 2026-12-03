CREATE TABLE "bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"course_id" integer NOT NULL,
	"play_date" date NOT NULL,
	"tee_time" text NOT NULL,
	"golfer_name" text NOT NULL,
	"email" text NOT NULL,
	"players" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_players_range" CHECK ("bookings"."players" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"description" text NOT NULL,
	"holes" integer DEFAULT 18 NOT NULL,
	"par" integer DEFAULT 72 NOT NULL,
	"first_tee" text NOT NULL,
	"last_tee" text NOT NULL,
	"interval_minutes" integer NOT NULL,
	"green_fee_cents" integer NOT NULL,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_course_date_idx" ON "bookings" USING btree ("course_id","play_date");
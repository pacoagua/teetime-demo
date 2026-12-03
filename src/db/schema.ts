import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  description: text("description").notNull(),
  holes: integer("holes").notNull().default(18),
  par: integer("par").notNull().default(72),
  // Tee sheet settings: first and last tee time ("HH:MM", course-local) and the gap between groups.
  firstTee: text("first_tee").notNull(),
  lastTee: text("last_tee").notNull(),
  intervalMinutes: integer("interval_minutes").notNull(),
  greenFeeCents: integer("green_fee_cents").notNull(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    // Stored as plain date + "HH:MM" text in the course's local time, so no time-zone conversion happens.
    playDate: date("play_date", { mode: "string" }).notNull(),
    teeTime: text("tee_time").notNull(),
    golferName: text("golfer_name").notNull(),
    email: text("email").notNull(),
    players: integer("players").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("bookings_course_date_idx").on(t.courseId, t.playDate),
    check("bookings_players_range", sql`${t.players} between 1 and 4`),
  ],
);

export type Course = typeof courses.$inferSelect;
export type Booking = typeof bookings.$inferSelect;

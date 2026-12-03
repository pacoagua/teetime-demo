import "server-only";
import { asc, desc, eq, and, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, courses, type Course } from "@/db/schema";
import { cached, getRedis } from "@/lib/redis";
import { MAX_PLAYERS_PER_TEE_TIME, teeSheet, toMinutes } from "@/lib/time";

export const cacheKeys = {
  courses: "courses:v1",
  availability: (courseId: number, date: string) => `availability:v1:${courseId}:${date}`,
  recentBookings: "feed:recent-bookings",
};

export type Slot = { time: string; booked: number; open: number };
export type RecentBooking = { golfer: string; course: string; date: string; time: string; players: number };

/** All courses. They rarely change, so they are cached in Redis for 5 minutes. */
export function getCourses(): Promise<Course[]> {
  return cached(cacheKeys.courses, 300, () => db.select().from(courses).orderBy(asc(courses.name)));
}

export async function getCourseBySlug(slug: string): Promise<Course | undefined> {
  return (await getCourses()).find((c) => c.slug === slug);
}

/** Players already booked at each tee time on one day, from Redis when warm. Cleared on every new booking. */
function getBookedCounts(courseId: number, date: string): Promise<Record<string, number>> {
  return cached(cacheKeys.availability(courseId, date), 120, async () => {
    const rows = await db
      .select({ teeTime: bookings.teeTime, booked: sql<number>`sum(${bookings.players})::int` })
      .from(bookings)
      .where(and(eq(bookings.courseId, courseId), eq(bookings.playDate, date)))
      .groupBy(bookings.teeTime);
    return Object.fromEntries(rows.map((r) => [r.teeTime, r.booked]));
  });
}

/**
 * The tee sheet for one course and day, with open spots per time.
 * Pass `notBefore` ("HH:MM") for today, to hide tee times that have already gone off.
 */
export async function getTeeSheet(course: Course, date: string, notBefore?: string): Promise<Slot[]> {
  const booked = await getBookedCounts(course.id, date);
  return teeSheet(course.firstTee, course.lastTee, course.intervalMinutes)
    .filter((time) => !notBefore || toMinutes(time) > toMinutes(notBefore))
    .map((time) => {
      const count = booked[time] ?? 0;
      return { time, booked: count, open: MAX_PLAYERS_PER_TEE_TIME - count };
    });
}

/** The latest bookings across all courses: a capped Redis list, or Postgres when Redis is unavailable. */
export async function getRecentBookings(limit = 8): Promise<RecentBooking[]> {
  const redis = await getRedis();
  if (redis) {
    try {
      const items = await redis.lRange(cacheKeys.recentBookings, 0, limit - 1);
      if (items.length > 0) return items.map((i) => JSON.parse(i) as RecentBooking);
    } catch (err) {
      console.error("[redis] feed read failed:", (err as Error).message);
    }
  }

  const rows = await db
    .select({
      golfer: bookings.golferName,
      course: courses.name,
      date: bookings.playDate,
      time: bookings.teeTime,
      players: bookings.players,
    })
    .from(bookings)
    .innerJoin(courses, eq(bookings.courseId, courses.id))
    .orderBy(desc(bookings.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, golfer: publicName(r.golfer) }));
}

/** "Jordan Smith" -> "Jordan S." so the public feed never shows full names. */
export function publicName(fullName: string): string {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

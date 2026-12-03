"use server";

import { and, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { cacheKeys, getCourses, publicName, type RecentBooking } from "@/lib/data";
import { getRedis, invalidate, rateLimit } from "@/lib/redis";
import {
  bookableDates,
  courseNow,
  formatDate,
  formatTime,
  MAX_PLAYERS_PER_TEE_TIME,
  teeSheet,
  toMinutes,
} from "@/lib/time";

export type BookingState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> }
  | { status: "success"; message: string };

const bookingSchema = z.object({
  courseId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  teeTime: z.string().regex(/^\d{2}:\d{2}$/, "Choose a tee time."),
  players: z.coerce.number().int().min(1).max(MAX_PLAYERS_PER_TEE_TIME),
  golferName: z.string().trim().min(2, "Enter your name.").max(60),
  email: z.email("Enter a valid email address.").max(120),
});

class SlotFullError extends Error {}

export async function bookTeeTime(_prev: BookingState, formData: FormData): Promise<BookingState> {
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
  }
  const input = parsed.data;

  // Rate limit per client IP: 5 booking attempts per 10 minutes.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!(await rateLimit(`book:${ip}`, 5, 600))) {
    return { status: "error", message: "Too many booking attempts. Please wait a few minutes and try again." };
  }

  // Re-check everything the form claims against the server's view of the world.
  const course = (await getCourses()).find((c) => c.id === input.courseId);
  if (!course) return { status: "error", message: "That course no longer exists." };

  const now = courseNow();
  if (!bookableDates(now.date).includes(input.date)) {
    return { status: "error", message: "That date is outside the booking window." };
  }
  const isValidSlot = teeSheet(course.firstTee, course.lastTee, course.intervalMinutes).includes(input.teeTime);
  const hasPassed = input.date === now.date && toMinutes(input.teeTime) <= toMinutes(now.time);
  if (!isValidSlot || hasPassed) {
    return { status: "error", message: "That tee time is not available. Please pick another." };
  }

  try {
    await db.transaction(async (tx) => {
      // Serialize bookings for this one tee time so two golfers can't both take the last spots.
      const lockKey = `${course.id}:${input.date}:${input.teeTime}`;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);

      const [{ booked }] = await tx
        .select({ booked: sql<number>`coalesce(sum(${bookings.players}), 0)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.courseId, course.id),
            eq(bookings.playDate, input.date),
            eq(bookings.teeTime, input.teeTime),
          ),
        );

      if (booked + input.players > MAX_PLAYERS_PER_TEE_TIME) {
        throw new SlotFullError(
          booked >= MAX_PLAYERS_PER_TEE_TIME
            ? "Someone just booked the last spot at that time. Please pick another."
            : `Only ${MAX_PLAYERS_PER_TEE_TIME - booked} spot(s) left at that time.`,
        );
      }

      await tx.insert(bookings).values({
        courseId: course.id,
        playDate: input.date,
        teeTime: input.teeTime,
        golferName: input.golferName,
        email: input.email,
        players: input.players,
      });
    });
  } catch (err) {
    if (err instanceof SlotFullError) {
      refresh();
      return { status: "error", message: err.message };
    }
    console.error("[booking] failed:", err);
    return { status: "error", message: "Something went wrong saving your booking. Please try again." };
  }

  // The booking is committed. Clear the cached tee sheet and add it to the public feed.
  await invalidate(cacheKeys.availability(course.id, input.date));
  await pushRecentBooking({
    golfer: publicName(input.golferName),
    course: course.name,
    date: input.date,
    time: input.teeTime,
    players: input.players,
  });

  refresh();
  return {
    status: "success",
    message: `Booked! ${input.players} player(s) at ${course.name}, ${formatDate(input.date, "long")} at ${formatTime(input.teeTime)}.`,
  };
}

async function pushRecentBooking(entry: RecentBooking) {
  const redis = await getRedis();
  if (!redis) return;
  try {
    await redis.multi().lPush(cacheKeys.recentBookings, JSON.stringify(entry)).lTrim(cacheKeys.recentBookings, 0, 19).exec();
  } catch (err) {
    console.error("[redis] feed write failed:", (err as Error).message);
  }
}

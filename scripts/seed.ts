/**
 * Resets the database to demo data: four fictional courses and a sprinkling of bookings
 * over the booking window. Also clears the Redis cache and rebuilds the recent-bookings feed.
 *
 *   npm run db:seed              reset to demo data (deletes all bookings)
 *   npm run db:seed -- --if-empty  only seed a database with no courses (used by the Vercel build)
 */
import { config } from "dotenv";
import { desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createClient } from "redis";
import { bookings, courses } from "../src/db/schema";
import { bookableDates, courseNow, teeSheet } from "../src/lib/time";

config({ path: ".env.local", quiet: true });

const COURSES = [
  {
    slug: "oak-hollow",
    name: "Oak Hollow Golf Club",
    city: "Santa Rosa, CA",
    description:
      "A walkable parkland layout under old valley oaks, with quick greens and a closing stretch that rewards patience.",
    holes: 18,
    par: 72,
    firstTee: "06:30",
    lastTee: "16:00",
    intervalMinutes: 10,
    greenFeeCents: 8500,
  },
  {
    slug: "bayview-links",
    name: "Bayview Links",
    city: "Half Moon Bay, CA",
    description: "Firm, fast links-style turf along the bluffs. Bring a windbreaker and a low ball flight.",
    holes: 18,
    par: 71,
    firstTee: "07:00",
    lastTee: "15:30",
    intervalMinutes: 12,
    greenFeeCents: 14500,
  },
  {
    slug: "redwood-ridge",
    name: "Redwood Ridge",
    city: "Felton, CA",
    description: "Tree-lined mountain course with dramatic elevation changes and some of the coolest summer rounds around.",
    holes: 18,
    par: 70,
    firstTee: "07:00",
    lastTee: "16:30",
    intervalMinutes: 10,
    greenFeeCents: 6900,
  },
  {
    slug: "vineyard-creek",
    name: "Vineyard Creek Nine",
    city: "Healdsburg, CA",
    description: "A friendly nine-hole loop through the vines. Great for a quick evening round or new golfers.",
    holes: 9,
    par: 34,
    firstTee: "08:00",
    lastTee: "18:00",
    intervalMinutes: 15,
    greenFeeCents: 3200,
  },
];

const FIRST = ["Alex", "Jordan", "Sam", "Taylor", "Morgan", "Casey", "Riley", "Jamie", "Drew", "Avery", "Quinn", "Reese"];
const LAST = ["Garcia", "Nguyen", "Smith", "Patel", "Kim", "Lopez", "Brown", "Chen", "Davis", "Martinez", "Wilson", "Lee"];

// Small deterministic random generator so every seed run produces the same data.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  const redisUrl = process.env.REDIS_URL ?? process.env.KV_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");

  const client = postgres(databaseUrl, { max: 1, prepare: false });
  const db = drizzle(client);

  if (process.argv.includes("--if-empty")) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(courses);
    if (count > 0) {
      console.log(`Database already has ${count} courses; skipping seed.`);
      await client.end();
      return;
    }
  }

  const random = mulberry32(42);
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];

  await db.execute(sql`truncate table ${bookings}, ${courses} restart identity cascade`);
  const inserted = await db.insert(courses).values(COURSES).returning();
  console.log(`Inserted ${inserted.length} courses`);

  const rows: (typeof bookings.$inferInsert)[] = [];
  for (const course of inserted) {
    for (const [dayIndex, date] of bookableDates(courseNow().date).entries()) {
      // Busier in the next few days and on weekends.
      const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
      const fill = (weekend ? 0.55 : 0.3) * (dayIndex < 4 ? 1.2 : 0.7);
      for (const teeTime of teeSheet(course.firstTee, course.lastTee, course.intervalMinutes)) {
        let remaining = 4;
        while (remaining > 0 && random() < fill) {
          const players = Math.min(remaining, 1 + Math.floor(random() * 4));
          const first = pick(FIRST);
          const last = pick(LAST);
          rows.push({
            courseId: course.id,
            playDate: date,
            teeTime,
            golferName: `${first} ${last}`,
            email: `${first}.${last}@example.com`.toLowerCase(),
            players,
          });
          remaining -= players;
        }
      }
    }
  }
  for (let i = 0; i < rows.length; i += 1000) await db.insert(bookings).values(rows.slice(i, i + 1000));
  console.log(`Inserted ${rows.length} bookings`);

  if (redisUrl) {
    const redis = await createClient({ url: redisUrl }).connect();
    const keys: string[] = [];
    for await (const batch of redis.scanIterator({ MATCH: "availability:*", COUNT: 500 })) keys.push(...batch);
    await redis.del([...keys, "courses:v1", "feed:recent-bookings"]);

    const latest = await db
      .select({
        golfer: bookings.golferName,
        course: courses.name,
        date: bookings.playDate,
        time: bookings.teeTime,
        players: bookings.players,
      })
      .from(bookings)
      .innerJoin(courses, eq(bookings.courseId, courses.id))
      .orderBy(desc(bookings.id))
      .limit(8);
    const feed = latest.reverse().map((b) => {
      const [first, last] = b.golfer.split(" ");
      return JSON.stringify({ ...b, golfer: `${first} ${last[0]}.` });
    });
    if (feed.length) await redis.lPush("feed:recent-bookings", feed);
    console.log(`Cleared ${keys.length + 2} Redis keys and rebuilt the recent-bookings feed`);
    redis.destroy();
  }

  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

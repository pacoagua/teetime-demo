# Fairway — tee time booking

A full-stack demo app: browse golf courses, see live availability for the next two weeks, and book a tee time.
The courses are fictional.

**Stack:** Next.js 16 (App Router, Cache Components, Server Actions) · PostgreSQL with Drizzle ORM · Redis · Tailwind CSS 4 · TypeScript

## What it demonstrates

- **Server Components with streaming.** Pages prerender a static shell; live data streams in through `<Suspense>`.
- **Server Actions** for booking, with Zod validation and every client-supplied value re-checked on the server.
- **Safe concurrent booking.** Each booking runs in a Postgres transaction holding an advisory lock on that one tee time, so two golfers can't both take the last spots (max 4 players per tee time).
- **Redis, three ways:**
  - Cache-aside for course data and each day's tee sheet, invalidated as soon as a booking commits
  - Fixed-window rate limiting on booking attempts per IP
  - A capped list powering the "Just booked" feed
- **Graceful degradation.** If Redis is missing or down, the app keeps working from Postgres alone.

## Run it locally

Requires Node.js 20.9+ and Docker.

```bash
npm install
cp .env.example .env.local   # local Postgres and Redis URLs
npm run db:up                # start Postgres and Redis in Docker
npm run db:migrate           # create tables
npm run db:seed              # demo courses and bookings
npm run dev                  # http://localhost:3000
```

## Deploy to Vercel

1. Import this repository in Vercel.
2. Under **Storage / Marketplace**, add **Neon** (Postgres) and **Upstash for Redis** and connect both to the project. They set `DATABASE_URL` and `REDIS_URL` (or `KV_URL`).
3. Create tables and demo data in the Neon database from your machine:
   ```bash
   DATABASE_URL="<Neon connection string>" REDIS_URL="<Upstash rediss:// URL>" npm run db:migrate
   DATABASE_URL="<Neon connection string>" REDIS_URL="<Upstash rediss:// URL>" npm run db:seed
   ```
4. Redeploy.

## Project layout

```
src/app/page.tsx                 Course list and "Just booked" feed
src/app/courses/[slug]/page.tsx  Course page: date picker and tee sheet
src/app/actions.ts               bookTeeTime server action
src/components/booking-panel.tsx Tee sheet grid and booking form (client component)
src/lib/data.ts                  Queries, with Redis caching
src/lib/redis.ts                 Redis client, cache-aside, invalidation, rate limiting
src/lib/time.ts                  Tee sheet and date helpers (course time zone)
src/db/schema.ts                 Drizzle schema
scripts/seed.ts                  Demo data
drizzle/                         SQL migrations
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | Generate route types and run TypeScript |
| `npm run lint` | ESLint |
| `npm run db:up` | Start local Postgres and Redis |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset to demo data |

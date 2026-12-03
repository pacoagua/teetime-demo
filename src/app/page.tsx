import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCourses, getRecentBookings, getTeeSheet } from "@/lib/data";
import { courseNow, formatDate, formatMoney, formatTime } from "@/lib/time";

export default function HomePage() {
  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight text-emerald-950 sm:text-4xl">Book your next tee time</h1>
        <p className="mt-2 max-w-2xl text-stone-600">
          Live availability for the next two weeks. Pick a course, choose a time, and you&apos;re on the tee sheet.
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
        <section aria-labelledby="courses-heading">
          <h2 id="courses-heading" className="sr-only">
            Courses
          </h2>
          <Suspense fallback={<CourseGridSkeleton />}>
            <CourseGrid />
          </Suspense>
        </section>

        <aside aria-labelledby="recent-heading" className="rounded-xl border border-stone-200 bg-white p-4">
          <h2 id="recent-heading" className="text-sm font-semibold uppercase tracking-wide text-stone-500">
            Just booked
          </h2>
          <Suspense fallback={<p className="mt-3 text-sm text-stone-400">Loading…</p>}>
            <RecentBookings />
          </Suspense>
        </aside>
      </div>
    </div>
  );
}

async function CourseGrid() {
  await connection(); // "Today" depends on the request time.
  const now = courseNow();
  const courses = await getCourses();
  const sheets = await Promise.all(courses.map((c) => getTeeSheet(c, now.date, now.time)));

  if (courses.length === 0) {
    return <p className="text-stone-600">No courses yet. Run the seed script to add some.</p>;
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {courses.map((course, i) => {
        const openTimes = sheets[i].filter((s) => s.open > 0).length;
        return (
          <li key={course.id}>
            <Link
              href={`/courses/${course.slug}`}
              className="group block h-full rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition hover:border-emerald-600 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold text-emerald-950 group-hover:text-emerald-700">{course.name}</h3>
                <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-sm font-medium text-emerald-800">
                  {formatMoney(course.greenFeeCents)}
                </span>
              </div>
              <p className="mt-1 text-sm text-stone-500">
                {course.city} · {course.holes} holes · Par {course.par}
              </p>
              <p className="mt-3 line-clamp-2 text-sm text-stone-600">{course.description}</p>
              <p className="mt-4 text-sm font-medium text-emerald-700">
                {openTimes > 0 ? `${openTimes} tee times open today →` : "Fully booked today — see other days →"}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function RecentBookings() {
  await connection();
  const recent = await getRecentBookings();
  if (recent.length === 0) return <p className="mt-3 text-sm text-stone-500">No bookings yet. Be the first!</p>;

  return (
    <ul className="mt-3 divide-y divide-stone-100">
      {recent.map((b, i) => (
        <li key={i} className="py-2 text-sm">
          <span className="font-medium">{b.golfer}</span>
          <span className="text-stone-500">
            {" "}
            · {b.players} {b.players === 1 ? "player" : "players"}
          </span>
          <div className="text-stone-500">
            {b.course} · {formatDate(b.date)} {formatTime(b.time)}
          </div>
        </li>
      ))}
    </ul>
  );
}

function CourseGridSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="h-44 animate-pulse rounded-xl border border-stone-200 bg-white" />
      ))}
    </ul>
  );
}

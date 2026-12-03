import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingPanel } from "@/components/booking-panel";
import { getCourseBySlug, getTeeSheet } from "@/lib/data";
import { bookableDates, courseNow, formatDate, formatMoney } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const course = await getCourseBySlug((await params).slug);
  return { title: course?.name ?? "Course not found" };
}

export default function CoursePage(props: PageProps<"/courses/[slug]">) {
  return (
    <Suspense fallback={<CoursePageSkeleton />}>
      <CourseDetails {...props} />
    </Suspense>
  );
}

async function CourseDetails({ params, searchParams }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const { date: requestedDate } = await searchParams;

  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const now = courseNow();
  const dates = bookableDates(now.date);
  const date = typeof requestedDate === "string" && dates.includes(requestedDate) ? requestedDate : now.date;
  const slots = await getTeeSheet(course, date, date === now.date ? now.time : undefined);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-sm text-emerald-700 hover:underline">
          ← All courses
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-emerald-950">{course.name}</h1>
            <p className="mt-1 text-stone-500">
              {course.city} · {course.holes} holes · Par {course.par} · {formatMoney(course.greenFeeCents)} per player
            </p>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-stone-600">{course.description}</p>
      </div>

      <nav aria-label="Choose a date" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2 pb-1">
          {dates.map((d) => {
            const selected = d === date;
            const [weekday, ...rest] = formatDate(d).split(" ");
            return (
              <li key={d}>
                <Link
                  href={`/courses/${course.slug}?date=${d}`}
                  scroll={false}
                  aria-current={selected ? "date" : undefined}
                  className={`flex w-16 flex-col items-center rounded-lg border px-2 py-2 text-sm transition ${
                    selected
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-stone-200 bg-white text-stone-700 hover:border-emerald-600"
                  }`}
                >
                  <span className="text-xs uppercase opacity-80">{d === now.date ? "Today" : weekday.replace(",", "")}</span>
                  <span className="font-semibold">{rest.join(" ")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* key resets the selected tee time when the date changes */}
      <BookingPanel key={date} courseId={course.id} date={date} slots={slots} feeCents={course.greenFeeCents} />
    </div>
  );
}

function CoursePageSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-hidden>
      <div className="h-10 w-2/3 rounded bg-stone-200" />
      <div className="h-16 rounded bg-stone-200" />
      <div className="h-80 rounded-xl bg-stone-200" />
    </div>
  );
}

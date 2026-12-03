// All courses in this demo are in one time zone. Dates are "YYYY-MM-DD" and times are "HH:MM", course-local.
export const COURSE_TIME_ZONE = "America/Los_Angeles";
export const BOOKING_WINDOW_DAYS = 14;
export const MAX_PLAYERS_PER_TEE_TIME = 4;

/** Today's date and the current "HH:MM" in the course time zone. Call only at request time. */
export function courseNow(now = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: COURSE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** Adds days to a "YYYY-MM-DD" date using calendar arithmetic (no time zones involved). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The dates a golfer can book: today plus the next BOOKING_WINDOW_DAYS - 1 days. */
export function bookableDates(today: string): string[] {
  return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i));
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Every tee time on a course's sheet, from first tee to last tee inclusive. */
export function teeSheet(firstTee: string, lastTee: string, intervalMinutes: number): string[] {
  const slots: string[] = [];
  for (let m = toMinutes(firstTee); m <= toMinutes(lastTee); m += intervalMinutes) slots.push(fromMinutes(m));
  return slots;
}

export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function formatDate(date: string, style: "short" | "long" = "short"): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: style === "long" ? "long" : "short",
    month: style === "long" ? "long" : "short",
    day: "numeric",
  });
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(
    cents / 100,
  );
}

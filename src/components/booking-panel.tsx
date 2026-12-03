"use client";

import { startTransition, useActionState, useState } from "react";
import { bookTeeTime, type BookingState } from "@/app/actions";
import type { Slot } from "@/lib/data";
import { formatDate, formatMoney, formatTime } from "@/lib/time";

type Props = { courseId: number; date: string; slots: Slot[]; feeCents: number };

export function BookingPanel({ courseId, date, slots, feeCents }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [players, setPlayers] = useState(2);
  const [state, formAction, pending] = useActionState<BookingState, FormData>(async (prev, formData) => {
    const result = await bookTeeTime(prev, formData);
    if (result.status === "success") setSelected(null); // closes the form; the refreshed sheet shows the new booking
    return result;
  }, { status: "idle" });

  const selectedSlot = slots.find((s) => s.time === selected && s.open > 0);
  const maxPlayers = selectedSlot?.open ?? 4;
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section aria-labelledby="sheet-heading" className="rounded-xl border border-stone-200 bg-white p-4">
        <h2 id="sheet-heading" className="font-semibold text-emerald-950">
          Tee sheet · {formatDate(date, "long")}
        </h2>
        {slots.length === 0 ? (
          <p className="mt-4 text-stone-500">No more tee times today. Pick another date.</p>
        ) : (
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {slots.map((slot) => {
              const isSelected = selected === slot.time;
              const full = slot.open === 0;
              return (
                <li key={slot.time}>
                  <button
                    type="button"
                    disabled={full}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelected(slot.time);
                      setPlayers((p) => Math.min(p, slot.open));
                    }}
                    className={`w-full rounded-lg border px-2 py-2 text-left transition ${
                      full
                        ? "cursor-not-allowed border-stone-100 bg-stone-50 text-stone-400"
                        : isSelected
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-stone-200 hover:border-emerald-600"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{formatTime(slot.time)}</span>
                    <span className={`block text-xs ${isSelected ? "text-emerald-100" : full ? "" : "text-stone-500"}`}>
                      {full ? "Full" : `${slot.open} open`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="book-heading" className="h-fit rounded-xl border border-stone-200 bg-white p-4">
        <h2 id="book-heading" className="font-semibold text-emerald-950">
          Your booking
        </h2>

        {state.status === "success" && (
          <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            {state.message}
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {state.message}
          </p>
        )}

        {!selectedSlot ? (
          <p className="mt-3 text-sm text-stone-500">Select an open tee time to continue.</p>
        ) : (
          <form
            // Submit manually instead of via the `action` prop, so React does not reset the
            // fields after an error and make the golfer retype their name and email.
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              startTransition(() => formAction(formData));
            }}
            className="mt-3 space-y-3"
          >
            <input type="hidden" name="courseId" value={courseId} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="teeTime" value={selectedSlot.time} />

            <p className="text-sm text-stone-600">
              {formatDate(date)} at <span className="font-semibold">{formatTime(selectedSlot.time)}</span>
            </p>

            <label className="block text-sm">
              <span className="font-medium">Players</span>
              <select
                name="players"
                value={players}
                onChange={(e) => setPlayers(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
              >
                {Array.from({ length: maxPlayers }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <Field label="Name" name="golferName" autoComplete="name" error={fieldErrors?.golferName} />
            <Field label="Email" name="email" type="email" autoComplete="email" error={fieldErrors?.email} />

            <div className="flex items-center justify-between border-t border-stone-100 pt-3 text-sm">
              <span className="text-stone-500">Total due at course</span>
              <span className="font-semibold">{formatMoney(feeCents * players)}</span>
            </div>

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {pending ? "Booking…" : "Book tee time"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  error,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  error?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        className={`mt-1 w-full rounded-lg border px-3 py-2 ${error ? "border-red-500" : "border-stone-300"}`}
      />
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

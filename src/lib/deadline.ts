// RSVP deadline helpers. Pure and client-safe, so the guest pages, admin pages and tests can share them.

/** Days a guest has to reply, counted from the day their first invitation was sent. Admins pick one when sending. */
export const RSVP_WINDOWS = [60, 30] as const;
export type RsvpWindow = (typeof RSVP_WINDOWS)[number];
export const RSVP_WINDOW_DAYS: RsvpWindow = 60; // the usual choice

/** Automatic reminders go out this many days before the deadline: 7 for 60 days to reply, 4 for 30 days. */
export const REMINDER_SCHEDULES: Record<RsvpWindow, number[]> = {
  60: [53, 46, 38, 30, 20, 10, 2],
  30: [23, 16, 9, 2],
};
export const cleanWindow = (w: unknown): RsvpWindow => (Number(w) === 30 ? 30 : 60);
/** The reminder schedule (days before the deadline) for a guest's window. */
export const scheduleFor = (window?: number | null) => REMINDER_SCHEDULES[cleanWindow(window ?? 60)];
export const REMINDER_DAYS_BEFORE = REMINDER_SCHEDULES[60];
export const AUTO_REMINDERS = REMINDER_DAYS_BEFORE.length;

import { TZ } from "./tz.ts";
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Today's date where the wedding is, as YYYY-MM-DD. */
export const todayCentral = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Adds days to a YYYY-MM-DD date. */
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Whole days from one YYYY-MM-DD date to another. */
export function daysBetween(from: string, to: string) {
  const t = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(to) - t(from)) / 86400000);
}

/** "Tuesday, March 2, 2027" (long) or "Mar 2" (short). */
export function fmtDue(day: string | null | undefined, style: "long" | "short" = "long") {
  if (!isDay(day)) return "";
  const [y, m, d] = day.split("-").map(Number);
  const opts: Intl.DateTimeFormatOptions = style === "long"
    ? { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
    : { month: "short", day: "numeric", timeZone: "UTC" };
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", opts);
}

/** True once the whole deadline day has passed where the wedding is. Guests can still reply on the day itself. */
export const pastDue = (due: string | null | undefined, today = todayCentral()) => isDay(due) && today > due;

/** How many automatic reminders should have gone out by today for this deadline. */
export const remindersDueBy = (due: string, today = todayCentral(), window?: number | null) =>
  scheduleFor(window).filter((before) => today >= addDays(due, -before)).length;

/** The dates the automatic reminders go out for a deadline. */
export const reminderDates = (due: string, window?: number | null) => scheduleFor(window).map((before) => addDays(due, -before));

/**
 * Whether attending guests may still change their meal choices (once), and until when.
 * The cut-off is `days` before the wedding day (YYYY-MM-DD); guests can still change on the cut-off day itself.
 * `days` 0 means changes are off.
 */
export function mealChangeWindow(days: number, weddingDay: string | null | undefined, today = todayCentral()): { open: boolean; until: string | null } {
  if (!days || !isDay(weddingDay)) return { open: false, until: null };
  const until = addDays(weddingDay, -days);
  return { open: !pastDue(until, today), until };
}

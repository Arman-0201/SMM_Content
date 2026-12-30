/** Offset of `tz` at an instant, in minutes. */
function offset(at: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at.getTime()) / 60000);
}
/** Local wall time in `tz` → instant. */
export function zoned(date: string, time: string, tz: string) {
  const guess = new Date(`${date}T${time}:00Z`);
  const first = new Date(guess.getTime() - offset(guess, tz) * 60000);
  return new Date(guess.getTime() - offset(first, tz) * 60000);
}
export const dateKey = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const timeKey = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
export const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();
export const toLocalInput = (d: Date | null | undefined, tz: string) => (d ? `${dateKey(d, tz)}T${timeKey(d, tz)}` : "");
export const fromLocalInput = (s: string, tz: string) => zoned(s.slice(0, 10), s.slice(11, 16), tz);
export const TZ = "Asia/Yerevan";
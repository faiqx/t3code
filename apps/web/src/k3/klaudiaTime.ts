/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: times on the Klaudia page. Clock times are local; the gap is in the largest sensible unit.
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const day = new Intl.DateTimeFormat(undefined, { weekday: "short" });

export function clockTime(iso: string, now: number): string {
  const date = new Date(iso);
  const sameDay = new Date(now).toDateString() === date.toDateString();
  return sameDay ? clock.format(date) : `${day.format(date)} ${clock.format(date)}`;
}

export function gap(iso: string, now: number): string {
  const minutes = Math.round(Math.abs(new Date(iso).getTime() - now) / 60_000);
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

const date = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "Today", "Yesterday", or "Sun 27 Dec": the heading a day's notifications sit under. */
export function dayLabel(iso: string, now: number): string {
  const then = new Date(iso);
  const days = Math.round(
    (new Date(now).setHours(0, 0, 0, 0) - new Date(then).setHours(0, 0, 0, 0)) / 86_400_000,
  );
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : date.format(then);
}

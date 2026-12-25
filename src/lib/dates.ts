const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Returns local calendar date as YYYY-MM-DD without using UTC conversion.
 */
export function getLocalDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses YYYY-MM-DD into a local Date at noon to avoid DST edge issues.
 */
export function parseLocalDateStr(dateStr: string): Date {
  const parts = dateStr.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysLocal(dateStr: string, days: number): string {
  const d = parseLocalDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return getLocalDateStr(d);
}

/**
 * Returns integer number of calendar days from fromDateStr to toDateStr.
 */
export function diffDaysLocal(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDateStr(fromDateStr);
  const to = parseLocalDateStr(toDateStr);
  const fromMid = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const toMid = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((toMid - fromMid) / (24 * 60 * 60 * 1000));
}

/**
 * Formats YYYY-MM-DD as "Thu, 24 Dec"
 */
export function formatDisplayDate(dateStr: string): string {
  const d = parseLocalDateStr(dateStr);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return `${hrs} hr`;
  return `${hrs} hr ${rem} min`;
}

export function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  const datePart = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const hours = d.getHours();
  const mins = pad2(d.getMinutes());
  const ampm = hours >= 12 ? "pm" : "am";
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${datePart}, ${h12}:${mins} ${ampm}`;
}

export function isValidDateStr(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = parseLocalDateStr(dateStr);
  return !Number.isNaN(parsed.getTime()) && getLocalDateStr(parsed) === dateStr;
}

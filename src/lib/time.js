export const nowIso = () => new Date().toISOString();

export const isPast = (iso) => new Date(iso).getTime() <= Date.now();

export const minutesUntil = (iso) => Math.round((new Date(iso).getTime() - Date.now()) / 60000);

/** "2 days 4 hours", "35 minutes", "0 minutes" — used in notification copy. */
export function humaniseDuration(minutes) {
  const total = Math.max(0, Math.round(minutes));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  const parts = [];
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (mins && !days) parts.push(`${mins} minute${mins === 1 ? '' : 's'}`);
  return parts.length ? parts.join(' ') : '0 minutes';
}

export function formatKickoff(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: 'Europe/London',
  });
}

// ------------------------------------------------------- zoned wall clock --

/**
 * "The day before, at six" is a wall clock time, and a wall clock does not
 * move at the same rate as the gap to a deadline. A fixed number of minutes
 * before kick off lands at a different hour every week, and crossing a clock
 * change would put it out by an hour. So the day-based reminders are worked
 * out on the calendar, in a named zone, rather than by subtracting minutes.
 */

/** What a given instant reads as on a wall clock in `timeZone`. */
export function wallClockIn(instantMs, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instantMs)).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    // Midnight comes back as hour 24 in some ICU versions.
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

const offsetAt = (instantMs, timeZone) => {
  const w = wallClockIn(instantMs, timeZone);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - instantMs;
};

/**
 * The instant at which a wall clock in `timeZone` reads this date and time.
 * Two passes: the first offset guess can be the wrong side of a clock change,
 * and re-reading it at the guessed instant settles it.
 */
export function instantOfWallClock({ year, month, day, hour = 0, minute = 0 }, timeZone) {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let pass = 0; pass < 2; pass += 1) guess = target - offsetAt(guess, timeZone);
  return guess;
}

/**
 * N days before `deadlineIso` on the calendar in `timeZone`, at `hh:mm` on
 * that day. Returns null if that lands at or after the deadline itself — "the
 * day before at 11pm" is not a reminder for a deadline at 8pm.
 */
export function daysBeforeAt(deadlineIso, days, time, timeZone) {
  const deadlineMs = new Date(deadlineIso).getTime();
  if (!Number.isFinite(deadlineMs)) return null;
  const [hour, minute] = String(time).split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;

  const local = wallClockIn(deadlineMs, timeZone);
  // Shift the calendar date, letting Date normalise month and year ends.
  const shifted = new Date(Date.UTC(local.year, local.month - 1, local.day - days));
  const sendAt = instantOfWallClock({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour,
    minute,
  }, timeZone);

  return sendAt < deadlineMs ? sendAt : null;
}

/**
 * The reminder wording, in one place, because the league admin and the
 * platform admin are choosing from the same list and it would be odd for the
 * two screens to call the same thing different things.
 *
 * Never more than two messages before a deadline: one of these, and the final
 * call.
 */
export const CHOICES = [
  ['days:3', '3 days before, at a set time'],
  ['days:2', '2 days before, at a set time'],
  ['days:1', 'The day before, at a set time'],
  ['offset:720', '12 hours before'],
  ['offset:120', '2 hours before'],
  ['none', 'No reminder'],
];

export const FINAL_CALLS = [
  [60, '1 hour before'],
  [30, '30 minutes before'],
  [0, 'No final call'],
];

/** "The day before at 18:00 (Europe/Dublin)" — for a summary line. */
export function describeRule(rule) {
  if (!rule || rule.kind === 'none') return 'No reminder';
  if (rule.kind === 'offset') {
    return rule.minutes % 60 === 0
      ? `${rule.minutes / 60} hours before`
      : `${rule.minutes} minutes before`;
  }
  const when = rule.days === 1 ? 'The day before' : `${rule.days} days before`;
  return `${when} at ${rule.time} (${rule.timeZone})`;
}

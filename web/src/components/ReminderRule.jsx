import { CHOICES, FINAL_CALLS } from '../lib/reminders.js';

/**
 * One reminder, said the way a person would say it: "the day before, at 18:00".
 *
 * The day-based options carry a wall clock time; the countdown ones do not,
 * because "two hours before, at six" is a contradiction. The zone comes from
 * the browser the first time somebody saves, and is shown so nobody has to
 * guess whose six o'clock is meant.
 */
export default function ReminderRule({ rule, onChange, finalCall, onFinalCall }) {
  const kindValue = rule.kind === 'days' ? `days:${rule.days}`
    : rule.kind === 'offset' ? `offset:${rule.minutes}`
    : 'none';

  function choose(value) {
    if (value === 'none') return onChange({ kind: 'none' });
    const [kind, amount] = value.split(':');
    if (kind === 'offset') return onChange({ kind: 'offset', minutes: Number(amount) });
    return onChange({
      kind: 'days',
      days: Number(amount),
      time: rule.time ?? '18:00',
      timeZone: rule.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }

  return (
    <>
      <label className="field">
        Remind players who have not picked
        <select value={kindValue} onChange={(event) => choose(event.target.value)}>
          {CHOICES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>

      {rule.kind === 'days' && (
        <label className="field" style={{ marginTop: 10 }}>
          At
          <input
            type="time"
            value={rule.time ?? '18:00'}
            onChange={(event) => onChange({ ...rule, time: event.target.value })}
            required
          />
          <span className="tiny dim">
            {rule.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone} time.
            {' '}Skipped if that moment has already passed when the fixtures land.
          </span>
        </label>
      )}

      <label className="field" style={{ marginTop: 12 }}>
        Final call, to everyone
        <select value={finalCall ?? 0} onChange={(event) => onFinalCall(Number(event.target.value))}>
          {FINAL_CALLS.map(([minutes, label]) => (
            <option key={minutes} value={minutes}>{label}</option>
          ))}
        </select>
      </label>
    </>
  );
}

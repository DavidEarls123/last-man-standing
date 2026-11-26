import { useState } from 'react';
import { api } from '../api.js';
import { Alert, Card } from './ui.jsx';

/**
 * When this league reminds its players.
 *
 * Reminders go to whoever has not picked yet; the final call goes to everyone,
 * pick or no pick. Both are the league's own business — how much nagging a
 * group wants is something only the person running it knows — so these sit
 * outside the setup that freezes at launch and can be changed any week.
 */
const CHOICES = [
  [4320, '3 days before'],
  [2880, '2 days before'],
  [1440, 'The day before'],
  [720, '12 hours before'],
  [120, '2 hours before'],
];

const FINAL_CALLS = [
  [60, '1 hour before'],
  [30, '30 minutes before'],
  [0, 'No final call'],
];

export default function ReminderTiming({ leagueId, reminders, onSaved, setToast }) {
  const [offsets, setOffsets] = useState(() => new Set(reminders?.offsets ?? []));
  const [finalCall, setFinalCall] = useState(reminders?.finalCall ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (minutes) => {
    const next = new Set(offsets);
    if (next.has(minutes)) next.delete(minutes); else next.add(minutes);
    setOffsets(next);
  };

  async function save(payload) {
    setBusy(true);
    setError('');
    try {
      const result = await api.patch(`/api/leagues/${leagueId}/reminders`, payload);
      setOffsets(new Set(result.reminders.offsets));
      setFinalCall(result.reminders.finalCall ?? 0);
      setToast?.('Reminder times saved');
      onSaved?.();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="When reminders go out">
      <p className="small muted" style={{ marginTop: 0 }}>
        Each deadline is the first kick off of its gameweek. Reminders go to anyone who still has
        not picked; the final call goes to everybody.
      </p>

      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
        <legend className="field-label">Remind players who have not picked</legend>
        {CHOICES.map(([minutes, label]) => (
          <label key={minutes} className="row-tight check-row">
            <input type="checkbox" checked={offsets.has(minutes)} onChange={() => toggle(minutes)} />
            <span>{label}</span>
          </label>
        ))}
        {offsets.size === 0 && (
          <Alert tone="warn">
            Nobody will be reminded at all. The final call below, if you keep one, is the only
            warning they will get.
          </Alert>
        )}
      </fieldset>

      <label className="field" style={{ marginTop: 14 }}>
        Final call, to everyone
        <select value={finalCall} onChange={(event) => setFinalCall(Number(event.target.value))}>
          {FINAL_CALLS.map(([minutes, label]) => (
            <option key={minutes} value={minutes}>{label}</option>
          ))}
        </select>
      </label>

      <Alert tone="error">{error}</Alert>

      <div className="row" style={{ marginTop: 12 }}>
        <button
          className="btn-primary grow"
          type="button"
          disabled={busy}
          onClick={() => save({ offsets: [...offsets], finalCallOffset: finalCall })}
        >{busy ? 'Saving…' : 'Save reminder times'}</button>
        <button
          className="btn-ghost"
          type="button"
          disabled={busy}
          onClick={() => save({ offsets: null, finalCallOffset: null })}
          title="Follow whatever the platform admin has set, now and in future"
        >Use the default</button>
      </div>

      <p className="tiny dim" style={{ marginBottom: 0, marginTop: 10 }}>
        Changes apply to the round in play too, not just the next one. If the platform admin
        switches notifications off entirely, nothing is sent whatever is set here.
      </p>
    </Card>
  );
}

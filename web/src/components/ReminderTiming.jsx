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
  [0, 'No reminder'],
];

const FINAL_CALLS = [
  [60, '1 hour before'],
  [30, '30 minutes before'],
  [0, 'No final call'],
];

export default function ReminderTiming({ leagueId, reminders, onSaved, setToast }) {
  const [offset, setOffset] = useState(reminders?.offsets?.[0] ?? 0);
  const [finalCall, setFinalCall] = useState(reminders?.finalCall ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(payload) {
    setBusy(true);
    setError('');
    try {
      const result = await api.patch(`/api/leagues/${leagueId}/reminders`, payload);
      setOffset(result.reminders.offsets[0] ?? 0);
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

      <label className="field">
        Remind players who have not picked
        <select value={offset} onChange={(event) => setOffset(Number(event.target.value))}>
          {CHOICES.map(([minutes, label]) => (
            <option key={minutes} value={minutes}>{label}</option>
          ))}
        </select>
      </label>

      {offset === 0 && finalCall === 0 && (
        <Alert tone="warn">
          Nothing will be sent before a deadline. Anybody who forgets gets no warning at all.
        </Alert>
      )}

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
          onClick={() => save({ offsets: offset ? [offset] : [], finalCallOffset: finalCall })}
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

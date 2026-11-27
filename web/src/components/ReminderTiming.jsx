import { useState } from 'react';
import { api } from '../api.js';
import { Alert, Card } from './ui.jsx';
import ReminderRule from './ReminderRule.jsx';
import { describeRule } from '../lib/reminders.js';

/**
 * When this league reminds its players.
 *
 * Reminders go to whoever has not picked yet; the final call goes to everyone,
 * pick or no pick. Two messages at most before any deadline. Both are the
 * league's own business — how much nagging a group wants is something only the
 * person running it knows — so these sit outside the setup that freezes at
 * launch and can be changed any week.
 */
export default function ReminderTiming({ leagueId, reminders, onSaved, setToast }) {
  const [rule, setRule] = useState(reminders?.rule ?? { kind: 'none' });
  const [finalCall, setFinalCall] = useState(reminders?.finalCall ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(payload) {
    setBusy(true);
    setError('');
    try {
      const result = await api.patch(`/api/leagues/${leagueId}/reminders`, payload);
      setRule(result.reminders.rule);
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
        not picked; the final call goes to everybody. Never more than these two.
      </p>

      <ReminderRule
        rule={rule}
        onChange={setRule}
        finalCall={finalCall}
        onFinalCall={setFinalCall}
      />

      {rule.kind === 'none' && finalCall === 0 && (
        <Alert tone="warn">
          Nothing will be sent before a deadline. Anybody who forgets gets no warning at all.
        </Alert>
      )}

      <Alert tone="error">{error}</Alert>

      <div className="row" style={{ marginTop: 12 }}>
        <button
          className="btn-primary grow"
          type="button"
          disabled={busy}
          onClick={() => save({ rule, finalCallOffset: finalCall })}
        >{busy ? 'Saving…' : 'Save reminder times'}</button>
        <button
          className="btn-ghost"
          type="button"
          disabled={busy}
          onClick={() => save({ rule: null, finalCallOffset: null })}
          title="Follow whatever the platform admin has set, now and in future"
        >Use the default</button>
      </div>

      <p className="tiny dim" style={{ marginBottom: 0, marginTop: 10 }}>
        Currently: {describeRule(rule)}. Changes apply to the round in play too, not just the next
        one. If the platform admin switches notifications off entirely, nothing is sent whatever is
        set here.
      </p>
    </Card>
  );
}

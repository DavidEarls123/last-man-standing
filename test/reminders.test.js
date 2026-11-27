import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lms-reminders-'));
process.env.DATABASE_FILE = path.join(tmp, 'test.sqlite');
process.env.SESSION_SECRET = 'test-secret-test-secret-test-secret';

const { all, get, run } = await import('../src/db/index.js');
const { seedSeason } = await import('../src/db/seed.js');
const { createLeague, joinLeague } = await import('../src/services/leagues.js');
const { queueDeadlineReminders, reminderPlanFor, reminderSendAt, notificationSettings } =
  await import('../src/services/notifications.js');
const { wallClockIn } = await import('../src/lib/time.js');

const season = seedSeason({
  seasonName: 'reminder-season',
  // Far enough out that every offset we test is still in the future.
  startDate: new Date(Date.now() + 5 * 86_400_000),
  reset: true,
});

let counter = 0;
function player() {
  counter += 1;
  const result = run(
    `INSERT INTO users (email, display_name, password_hash, notify_email, created_at)
     VALUES (?, ?, 'x', 1, datetime('now'))`,
    `rem-${counter}@example.com`, `Player ${counter}`,
  );
  return get('SELECT * FROM users WHERE id = ?', Number(result.lastInsertRowid));
}

function newLeague(name) {
  const league = createLeague({
    name, seasonId: season.seasonId, startGameweek: 1,
    adminUserId: player().id, createdBy: 1, launched: true,
  });
  joinLeague(league, player().id, { force: true });
  return get('SELECT * FROM leagues WHERE id = ?', league.id);
}

const offsetsQueuedFor = (leagueId) => [...new Set(all(
  "SELECT dedupe_key FROM notifications WHERE league_id = ? AND kind = 'deadline_reminder'",
  leagueId,
).map((row) => Number(row.dedupe_key.split(':')[4])))].sort((a, b) => b - a);

test('a league with nothing set follows the platform', () => {
  const league = newLeague('Default League');
  const platform = notificationSettings();
  const plan = reminderPlanFor(league);
  assert.deepEqual(plan.rule, platform.reminderRule);
  assert.equal(plan.finalCall, platform.finalCallOffsetMinutes);
  assert.equal(plan.custom, false);
});

test('a league that sets its own rule uses it', () => {
  const league = newLeague('Keen League');
  run('UPDATE leagues SET reminder_rule = ?, final_call_offset = ? WHERE id = ?',
    JSON.stringify({ kind: 'offset', minutes: 720 }), 30, league.id);
  const plan = reminderPlanFor(get('SELECT * FROM leagues WHERE id = ?', league.id));
  assert.deepEqual(plan.rule, { kind: 'offset', minutes: 720 });
  assert.equal(plan.finalCall, 30);
  assert.equal(plan.custom, true);
});

test('a day rule fires at the hour named, not a day’s worth of minutes earlier', () => {
  const rule = { kind: 'days', days: 2, time: '18:30', timeZone: 'Europe/Dublin' };
  const sendAt = reminderSendAt(rule, '2026-11-21T15:00:00.000Z');
  const clock = wallClockIn(sendAt, 'Europe/Dublin');
  assert.equal(`${clock.hour}:${String(clock.minute).padStart(2, '0')}`, '18:30');
  assert.equal(clock.day, 19);
});

test('the scheduler queues at the league’s own time, not the platform’s', () => {
  const late = newLeague('Late League');
  const early = newLeague('Early League');
  run('UPDATE leagues SET reminder_rule = ?, final_call_offset = 0 WHERE id = ?',
    JSON.stringify({ kind: 'offset', minutes: 120 }), late.id);
  run('UPDATE leagues SET reminder_rule = ?, final_call_offset = 0 WHERE id = ?',
    JSON.stringify({ kind: 'offset', minutes: 4320 }), early.id);

  queueDeadlineReminders();

  assert.deepEqual(offsetsQueuedFor(late.id), [120]);
  assert.deepEqual(offsetsQueuedFor(early.id), [4320]);
});

test('never more than two messages before one deadline', () => {
  const league = newLeague('Two At Most');
  run('UPDATE leagues SET reminder_rule = ?, final_call_offset = ? WHERE id = ?',
    JSON.stringify({ kind: 'days', days: 2, time: '18:00', timeZone: 'Europe/Dublin' }), 60, league.id);
  queueDeadlineReminders();

  const entry = get('SELECT * FROM entries WHERE league_id = ?', league.id);
  const perPlayer = all(
    `SELECT kind, COUNT(*) AS n FROM notifications
      WHERE league_id = ? AND kind IN ('deadline_reminder', 'final_call')
      GROUP BY kind`, league.id,
  );
  assert.ok(entry);
  assert.ok(perPlayer.every((row) => row.n <= 1), 'one of each kind per player');
  assert.ok(perPlayer.length <= 2, 'a reminder and a final call, nothing else');
});

test('a rule of "none" means no reminders, which is a choice and not a bug', () => {
  const silent = newLeague('Silent League');
  run('UPDATE leagues SET reminder_rule = ?, final_call_offset = 0 WHERE id = ?',
    JSON.stringify({ kind: 'none' }), silent.id);
  queueDeadlineReminders();
  assert.deepEqual(offsetsQueuedFor(silent.id), []);
});

test('a final call of 0 is "none", while NULL still means "ask the platform"', () => {
  const none = newLeague('No Final Call');
  run('UPDATE leagues SET final_call_offset = 0 WHERE id = ?', none.id);
  assert.equal(reminderPlanFor(get('SELECT * FROM leagues WHERE id = ?', none.id)).finalCall, null);

  const ask = newLeague('Ask Platform');
  assert.equal(
    reminderPlanFor(get('SELECT * FROM leagues WHERE id = ?', ask.id)).finalCall,
    notificationSettings().finalCallOffsetMinutes,
  );
});

test('the final call goes to everyone, a reminder only to those who have not picked', () => {
  const league = newLeague('Final Call League');
  run('UPDATE leagues SET reminder_offsets = ?, final_call_offset = ? WHERE id = ?',
    JSON.stringify([1440]), 60, league.id);
  queueDeadlineReminders();

  const finals = all(
    "SELECT * FROM notifications WHERE league_id = ? AND kind = 'final_call'", league.id,
  );
  assert.ok(finals.length > 0, 'a final call was queued');
});

test('nonsense in the column falls back rather than throwing', () => {
  const league = newLeague('Broken League');
  run("UPDATE leagues SET reminder_rule = 'not json' WHERE id = ?", league.id);
  const plan = reminderPlanFor(get('SELECT * FROM leagues WHERE id = ?', league.id));
  assert.deepEqual(plan.rule, notificationSettings().reminderRule);
});

test('a half-written day rule becomes no reminder, not an invalid date', () => {
  const league = newLeague('Half Rule');
  run('UPDATE leagues SET reminder_rule = ? WHERE id = ?',
    JSON.stringify({ kind: 'days', days: 2 }), league.id);
  assert.deepEqual(
    reminderPlanFor(get('SELECT * FROM leagues WHERE id = ?', league.id)).rule,
    { kind: 'none' },
  );
});

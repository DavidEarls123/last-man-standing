import test from 'node:test';
import assert from 'node:assert/strict';
import { daysBeforeAt, instantOfWallClock, wallClockIn } from '../src/lib/time.js';

const DUBLIN = 'Europe/Dublin';
const iso = (ms) => new Date(ms).toISOString();

test('a wall clock reads differently either side of a clock change', () => {
  // Late October: Ireland is on UTC. Late June: UTC+1.
  assert.equal(wallClockIn(Date.UTC(2026, 10, 15, 15, 0), DUBLIN).hour, 15);
  assert.equal(wallClockIn(Date.UTC(2026, 5, 15, 15, 0), DUBLIN).hour, 16);
});

test('a wall clock time resolves back to the right instant in both halves of the year', () => {
  assert.equal(iso(instantOfWallClock({ year: 2026, month: 11, day: 15, hour: 18 }, DUBLIN)),
    '2026-11-15T18:00:00.000Z', 'winter: same as UTC');
  assert.equal(iso(instantOfWallClock({ year: 2026, month: 6, day: 15, hour: 18 }, DUBLIN)),
    '2026-06-15T17:00:00.000Z', 'summer: an hour ahead of UTC');
});

test('the day before at six means six, not twenty-four hours earlier', () => {
  // A Saturday 15:00 kick off in winter.
  const deadline = '2026-11-21T15:00:00.000Z';
  assert.equal(iso(daysBeforeAt(deadline, 1, '18:00', DUBLIN)), '2026-11-20T18:00:00.000Z');
  assert.equal(iso(daysBeforeAt(deadline, 2, '18:00', DUBLIN)), '2026-11-19T18:00:00.000Z');
  assert.equal(iso(daysBeforeAt(deadline, 3, '09:30', DUBLIN)), '2026-11-18T09:30:00.000Z');
});

test('crossing the autumn clock change still lands at six on the clock', () => {
  // Ireland goes back on 25 October 2026. A deadline on the 26th, reminder on
  // the 24th, is across it: 18:00 local is 17:00Z before and 18:00Z after.
  const deadline = '2026-10-26T20:00:00.000Z';
  const sendAt = daysBeforeAt(deadline, 2, '18:00', DUBLIN);
  assert.equal(iso(sendAt), '2026-10-24T17:00:00.000Z');
  assert.equal(wallClockIn(sendAt, DUBLIN).hour, 18, 'six in the evening, whatever UTC says');
});

test('crossing the spring clock change too', () => {
  // Ireland goes forward on 29 March 2026.
  const deadline = '2026-03-30T19:00:00.000Z';
  const sendAt = daysBeforeAt(deadline, 2, '18:00', DUBLIN);
  assert.equal(wallClockIn(sendAt, DUBLIN).hour, 18);
  assert.equal(iso(sendAt), '2026-03-28T18:00:00.000Z', 'still on GMT two days before');
});

test('it works in a zone on the other side of the world', () => {
  const deadline = '2026-11-21T07:30:00.000Z';
  const sendAt = daysBeforeAt(deadline, 1, '19:00', 'Australia/Sydney');
  assert.equal(wallClockIn(sendAt, 'Australia/Sydney').hour, 19);
  assert.ok(sendAt < new Date(deadline).getTime());
});

test('month and year ends are ordinary days', () => {
  assert.equal(iso(daysBeforeAt('2026-01-02T15:00:00.000Z', 3, '12:00', DUBLIN)),
    '2025-12-30T12:00:00.000Z');
  assert.equal(iso(daysBeforeAt('2026-03-02T15:00:00.000Z', 3, '12:00', DUBLIN)),
    '2026-02-27T12:00:00.000Z');
});

test('a reminder that would land after its own deadline is no reminder', () => {
  // The day before at 23:00, for a deadline at 20:00 the next evening, is fine.
  assert.ok(daysBeforeAt('2026-11-21T20:00:00.000Z', 1, '23:00', DUBLIN));
  // But "today at 23:00" for a deadline today at 20:00 is not.
  assert.equal(daysBeforeAt('2026-11-21T20:00:00.000Z', 0, '23:00', DUBLIN), null);
});

test('nonsense in, null out, rather than an invalid date downstream', () => {
  assert.equal(daysBeforeAt('not a date', 1, '18:00', DUBLIN), null);
  assert.equal(daysBeforeAt('2026-11-21T20:00:00.000Z', 1, 'teatime', DUBLIN), null);
});

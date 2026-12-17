// Unit tests for tgcloud/lib/remind.js — plain Node, no platform needed.
//   node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWhen, formatWhen, formatIn, KST_OFFSET_MS } from '../tgcloud/lib/remind.js';

// Fixed "now": 2026-12-17 12:00 KST = 03:00 UTC
const NOW = Date.UTC(2026, 11, 17, 3, 0, 0);
const kst = (y, mo, d, hh, mi) => Date.UTC(y, mo - 1, d, hh, mi) - KST_OFFSET_MS;

test('relative durations', () => {
  assert.deepEqual(parseWhen('in 2h check the lab', NOW), { dueMs: NOW + 7200000, rest: 'check the lab' });
  assert.deepEqual(parseWhen('in 45m tea', NOW), { dueMs: NOW + 2700000, rest: 'tea' });
  assert.deepEqual(parseWhen('in 1h 30m tea', NOW), { dueMs: NOW + 5400000, rest: 'tea' });
  assert.deepEqual(parseWhen('in 2h30m tea', NOW), { dueMs: NOW + 9000000, rest: 'tea' });
  assert.deepEqual(parseWhen('in 3 days pay rent', NOW), { dueMs: NOW + 3 * 86400000, rest: 'pay rent' });
});

test('today / tomorrow', () => {
  assert.deepEqual(parseWhen('tomorrow 09:00 submit', NOW), { dueMs: kst(2026, 12, 18, 9, 0), rest: 'submit' });
  assert.deepEqual(parseWhen('today 21:30 call', NOW), { dueMs: kst(2026, 12, 17, 21, 30), rest: 'call' });
});

test('absolute date', () => {
  assert.deepEqual(parseWhen('2026-12-24 18:00 call Mubina', NOW), { dueMs: kst(2026, 12, 24, 18, 0), rest: 'call Mubina' });
});

test('bare time: today if ahead, tomorrow if passed', () => {
  assert.deepEqual(parseWhen('21:30 revise DS', NOW), { dueMs: kst(2026, 12, 17, 21, 30), rest: 'revise DS' });
  assert.deepEqual(parseWhen('11:00 missed it', NOW), { dueMs: kst(2026, 12, 18, 11, 0), rest: 'missed it' });
});

test('errors', () => {
  assert.equal(parseWhen('', NOW).error, 'empty');
  assert.equal(parseWhen('in soon', NOW).error, 'bad-duration');
  assert.equal(parseWhen('2026-02-30 10:00 x', NOW).error, 'bad-date');
  assert.equal(parseWhen('tomorrow 25:00 x', NOW).error, 'bad-time');
  assert.equal(parseWhen('today 09:00 past', NOW).error, 'past');
  assert.equal(parseWhen('whenever', NOW).error, 'unrecognised');
});

test('formatting', () => {
  assert.equal(formatWhen(kst(2026, 12, 18, 9, 0)), 'Fri 18 Dec, 09:00 KST');
  assert.equal(formatIn(NOW + 7200000, NOW), 'in 2h');
  assert.equal(formatIn(NOW + 5400000, NOW), 'in 1h 30m');
  assert.equal(formatIn(NOW + 3 * 86400000 + 4 * 3600000, NOW), 'in 3d 4h');
});

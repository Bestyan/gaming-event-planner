import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatNameList } from '../src/domain/export.ts';
import { splitRoster } from '../src/domain/roster.ts';

describe('splitRoster', () => {
  const entries = ['a', 'b', 'c', 'd', 'e'];

  it('fills players first and puts the rest on the waitlist in registration order', () => {
    assert.deepEqual(splitRoster(entries, 3), { players: ['a', 'b', 'c'], waitlist: ['d', 'e'] });
  });

  it('moves the latest players to the top of the waitlist when the maximum is lowered', () => {
    assert.deepEqual(splitRoster(entries, 2), { players: ['a', 'b'], waitlist: ['c', 'd', 'e'] });
  });

  it('promotes the first waitlist entry when a player leaves', () => {
    const withoutB = entries.filter((entry) => entry !== 'b');
    assert.deepEqual(splitRoster(withoutB, 3), { players: ['a', 'c', 'd'], waitlist: ['e'] });
  });

  it('promotes waitlist entries when the maximum is raised', () => {
    assert.deepEqual(splitRoster(entries, 10), { players: entries, waitlist: [] });
  });
});

describe('formatNameList', () => {
  it('puts one name per line and ends with an empty line', () => {
    assert.equal(formatNameList(['Alice', 'Bob']), 'Alice\nBob\n');
  });

  it('returns an empty file for an empty list', () => {
    assert.equal(formatNameList([]), '');
  });
});

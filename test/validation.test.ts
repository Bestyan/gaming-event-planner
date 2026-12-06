import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  confirmationMatches,
  sanitizeText,
  validateDescription,
  validateEntry,
  validateRegistration,
  validateRound,
} from '../src/domain/validation.ts';

const validRound = {
  name: '  Catan  ',
  description: 'Trading\r\nand building',
  playingTime: '60-90 min',
  minPlayers: '3',
  maxPlayers: '4',
  responsible: 'Alex',
};

describe('sanitizeText', () => {
  it('trims, normalizes to NFC and strips control and bidi characters', () => {
    assert.equal(sanitizeText('  Cafe\u0301\u0000 \u202Eevil  '), 'Café  evil');
  });

  it('keeps newlines only for multiline fields', () => {
    assert.equal(sanitizeText('a\r\nb\tc', { multiline: true }), 'a\nbc');
    assert.equal(sanitizeText('a\r\nb'), 'a b');
  });

  it('replaces lone surrogates so the text encodes as valid UTF-8', () => {
    assert.equal(sanitizeText('a\uD800b'), 'a\uFFFDb');
  });

  it('keeps emoji sequences intact', () => {
    assert.equal(sanitizeText('👨‍👩‍👧 Team'), '👨‍👩‍👧 Team');
  });

  it('returns an empty string for non-strings', () => {
    assert.equal(sanitizeText(undefined), '');
    assert.equal(sanitizeText(['x']), '');
  });
});

describe('validateRound', () => {
  it('accepts a valid round and returns sanitized values', () => {
    const result = validateRound(validRound);
    assert.ok(result.ok);
    assert.deepEqual(result.value, {
      name: 'Catan',
      description: 'Trading\nand building',
      playingTime: '60-90 min',
      minPlayers: 3,
      maxPlayers: 4,
      responsible: 'Alex',
    });
  });

  it('rejects empty and whitespace-only fields', () => {
    const result = validateRound({ ...validRound, name: '   ', responsible: '' });
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ['name', 'responsible']);
  });

  it('enforces max lengths in characters, not bytes', () => {
    assert.ok(validateRound({ ...validRound, name: 'ä'.repeat(50) }).ok);
    const tooLong = validateRound({ ...validRound, name: 'a'.repeat(51), responsible: 'b'.repeat(101) });
    assert.ok(!tooLong.ok);
    assert.deepEqual(Object.keys(tooLong.errors).sort(), ['name', 'responsible']);
  });

  it('only accepts whole numbers between 2 and 99 for player counts', () => {
    for (const bad of ['1', '100', '2.5', '-3', 'four', '1e1']) {
      assert.ok(!validateRound({ ...validRound, minPlayers: bad }).ok, `minPlayers=${bad}`);
    }
    assert.ok(validateRound({ ...validRound, minPlayers: '2', maxPlayers: '99' }).ok);
  });

  it('requires minimum players <= maximum players', () => {
    const result = validateRound({ ...validRound, minPlayers: '5', maxPlayers: '4' });
    assert.ok(!result.ok);
    assert.ok(result.errors.maxPlayers);
    assert.ok(validateRound({ ...validRound, minPlayers: '4', maxPlayers: '4' }).ok);
  });
});

describe('validateRegistration / validateEntry', () => {
  it('requires a name and allows an empty comment', () => {
    assert.ok(validateRegistration({ name: ' Bob ', comment: '' }).ok);
    assert.ok(!validateRegistration({ name: '  ', comment: 'hi' }).ok);
    assert.ok(!validateEntry({ name: '' }).ok);
  });

  it('limits name to 50 and comment to 100 characters', () => {
    const result = validateRegistration({ name: 'n'.repeat(51), comment: 'c'.repeat(101) });
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ['comment', 'name']);
  });
});

describe('validateDescription', () => {
  it('allows an empty description but limits it to 500 characters', () => {
    assert.ok(validateDescription({ description: '' }).ok);
    assert.ok(!validateDescription({ description: 'x'.repeat(501) }).ok);
  });
});

describe('confirmationMatches', () => {
  it('requires the exact name, ignoring surrounding whitespace', () => {
    assert.ok(confirmationMatches('  Catan ', 'Catan'));
    assert.ok(!confirmationMatches('catan', 'Catan'));
    assert.ok(!confirmationMatches(undefined, 'Catan'));
  });
});

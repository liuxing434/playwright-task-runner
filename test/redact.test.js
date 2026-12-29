import assert from 'node:assert/strict';
import test from 'node:test';
import { redact, redactDeep } from '../src/core/redact.js';

test('redacts sensitive keys at nested levels', () => {
  const result = redactDeep({
    user: {
      password: 'hidden',
      details: [{ accessToken: 'hidden', label: 'visible' }],
    },
  });

  assert.deepEqual(result, {
    user: {
      password: '[REDACTED]',
      details: [{ accessToken: '[REDACTED]', label: 'visible' }],
    },
  });
});

test('redacts shallow values without traversing nested objects', () => {
  const result = redact({
    apiKey: 'hidden',
    nested: { secret: 'untouched' },
  });

  assert.deepEqual(result, {
    apiKey: '[REDACTED]',
    nested: { secret: 'untouched' },
  });
});

test('handles cyclic structures', () => {
  const value = { label: 'visible' };
  value.self = value;

  assert.deepEqual(redactDeep(value), {
    label: 'visible',
    self: '[Circular]',
  });
});

test('masks API-key, bearer-token, and phone-number patterns', () => {
  const apiKey = ['sk', 'sample', 'placeholder'].join('-');
  const phoneNumber = Array(11).fill('0').join('');
  const result = redactDeep(
    `${apiKey} Bearer ${'placeholder'} ${phoneNumber}`,
  );

  assert.equal(
    result,
    '[REDACTED] Bearer [REDACTED] [REDACTED]',
  );
});

test('caps string length when requested', () => {
  assert.equal(redactDeep('abcdefgh', { maxLen: 4 }), 'abcd');
});

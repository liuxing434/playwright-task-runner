import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { readJson, writeJson } from '../src/core/state.js';

test('writes JSON atomically and reads it back', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'task-runner-state-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const file = path.join(directory, 'nested', 'state.json');
  const value = { task: 'example', count: 2 };

  writeJson(file, value);
  writeJson(file, { ...value, count: 3 });

  const updatedValue = { ...value, count: 3 };
  assert.deepEqual(readJson(file), updatedValue);
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(updatedValue, null, 2));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['state.json']);
});

test('returns the fallback when the file is missing or invalid', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'task-runner-state-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const fallback = { available: false };
  assert.equal(readJson(path.join(directory, 'missing.json'), fallback), fallback);

  const invalidFile = path.join(directory, 'invalid.json');
  fs.writeFileSync(invalidFile, '{');
  assert.equal(readJson(invalidFile, fallback), fallback);
});

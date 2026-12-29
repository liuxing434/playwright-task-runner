import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  acquireLock,
  expireStaleLocks,
  releaseLock,
  withLock,
} from '../src/core/lock.js';

function createLockDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'task-runner-lock-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('only one lock with the same name is acquired until released', (t) => {
  const dir = createLockDirectory(t);
  const options = { dir };

  assert.equal(acquireLock('shared', options), true);
  assert.equal(acquireLock('shared', options), false);

  releaseLock('shared', options);
  assert.equal(acquireLock('shared', options), true);
  releaseLock('shared', options);
});

test('reclaims a lock whose recorded process is dead', (t) => {
  const dir = createLockDirectory(t);
  const file = path.join(dir, 'stale.lock');
  fs.writeFileSync(file, JSON.stringify({ pid: -1, createdAt: 'old' }));

  assert.equal(acquireLock('stale', { dir }), true);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).pid, process.pid);
});

test('expires old lock files', (t) => {
  const dir = createLockDirectory(t);
  const file = path.join(dir, 'old.lock');
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid }));
  const oldTime = new Date(Date.now() - 5000);
  fs.utimesSync(file, oldTime, oldTime);

  assert.equal(expireStaleLocks(dir, 1000), 1);
  assert.equal(fs.existsSync(file), false);
});

test('withLock releases the lock when the callback throws', (t) => {
  const dir = createLockDirectory(t);
  const options = { dir };

  assert.throws(() => withLock('throwing', () => {
    throw new Error('callback failed');
  }, options), /callback failed/);
  assert.equal(fs.existsSync(path.join(dir, 'throwing.lock')), false);
  assert.equal(acquireLock('throwing', options), true);
});

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  isPidAlive,
  readPidFile,
  shouldRestart,
  spawnSupervised,
  writePidFile,
} from '../src/core/supervisor.js';

test('writes and reads a pid record', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'supervisor-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const pidFile = join(directory, 'locks', 'supervisor.json');

  writePidFile(pidFile, process.pid);

  assert.deepEqual(readPidFile(pidFile), { pid: process.pid });
  assert.equal(isPidAlive(process.pid), true);
});

test('spawns a supervised child and removes its pid file on exit', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'supervisor-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const pidFile = join(directory, 'supervisor.json');
  const child = spawnSupervised(
    process.execPath,
    ['-e', 'setTimeout(() => {}, 250)'],
    { pidFile, stdio: 'ignore' },
  );

  assert.ok(child.pid);
  assert.deepEqual(readPidFile(pidFile), {
    pid: child.pid,
    command: process.execPath,
  });
  await new Promise((resolve, reject) => {
    child.once('exit', resolve);
    child.once('error', reject);
  });

  assert.throws(() => readFileSync(pidFile), { code: 'ENOENT' });
});

test('allows restarts up to the configured limit', () => {
  const now = Date.now();
  const options = { windowMs: 60000, maxRestarts: 2 };

  assert.equal(shouldRestart([now - 1000, now - 500], options), true);
  assert.equal(shouldRestart([now - 1000, now - 500, now], options), false);
  assert.equal(shouldRestart([now - 61000, now], { maxRestarts: 1 }), true);
});

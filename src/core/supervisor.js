import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { kill } from 'node:process';

export function writePidFile(file, pid, command) {
  mkdirSync(dirname(file), { recursive: true });
  const record = command === undefined ? { pid } : { pid, command };
  writeFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
}

export function readPidFile(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function removePidFile(file, pid) {
  try {
    if (readPidFile(file).pid === pid) {
      unlinkSync(file);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

export function spawnSupervised(command, args = [], options = {}) {
  const { pidFile = join('locks', 'supervisor.json'), ...spawnOptions } = options;
  const child = spawn(command, args, spawnOptions);

  if (child.pid !== undefined) {
    try {
      writePidFile(pidFile, child.pid, command);
    } catch (error) {
      child.kill();
      throw error;
    }

    child.once('exit', () => removePidFile(pidFile, child.pid));
    child.once('error', () => removePidFile(pidFile, child.pid));
  }

  return child;
}

export function shouldRestart(log, options = {}) {
  const windowMs = options.windowMs ?? 60000;
  const maxRestarts = options.maxRestarts ?? 5;
  const now = Date.now();
  const recentRestarts = log.filter(
    (timestamp) =>
      Number.isFinite(timestamp) &&
      timestamp >= now - windowMs &&
      timestamp <= now,
  );

  return recentRestarts.length <= maxRestarts;
}

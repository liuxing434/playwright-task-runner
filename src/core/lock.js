import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const DEFAULT_TTL_MS = 60000;

function getLockPath(name, options = {}) {
  const directory = options.dir ?? path.join(process.cwd(), 'locks');
  return path.join(directory, `${name}.lock`);
}

function readLockInfo(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function isStaleLock(file, ttlMs) {
  let stats;
  try {
    stats = fs.statSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return true;
    }
    throw error;
  }

  if (Date.now() - stats.mtimeMs > ttlMs) {
    return true;
  }

  const info = readLockInfo(file);
  return Number.isInteger(info?.pid) && !isPidAlive(info.pid);
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

export function acquireLock(name, options = {}) {
  const file = getLockPath(name, options);
  const directory = path.dirname(file);
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  fs.mkdirSync(directory, { recursive: true });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let descriptor;
    try {
      descriptor = fs.openSync(file, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }

      if (!isStaleLock(file, ttlMs)) {
        return false;
      }

      try {
        fs.unlinkSync(file);
      } catch (unlinkError) {
        if (unlinkError.code !== 'ENOENT') {
          throw unlinkError;
        }
      }
      continue;
    }

    try {
      fs.writeFileSync(descriptor, JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
      }), 'utf8');
    } catch (error) {
      fs.closeSync(descriptor);
      fs.rmSync(file, { force: true });
      throw error;
    }
    fs.closeSync(descriptor);
    return true;
  }

  return false;
}

export function releaseLock(name, options = {}) {
  try {
    fs.unlinkSync(getLockPath(name, options));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

export function withLock(name, fn, options = {}) {
  if (!acquireLock(name, options)) {
    throw new Error(`Unable to acquire lock: ${name}`);
  }

  let result;
  try {
    result = fn();
  } catch (error) {
    releaseLock(name, options);
    throw error;
  }

  if (result !== null && result !== undefined && typeof result.then === 'function') {
    return Promise.resolve(result).finally(() => releaseLock(name, options));
  }

  releaseLock(name, options);
  return result;
}

export function expireStaleLocks(dir, ttlMs = DEFAULT_TTL_MS) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return 0;
    }
    throw error;
  }

  let removed = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.lock')) {
      continue;
    }

    const file = path.join(dir, entry.name);
    if (!isStaleLock(file, ttlMs)) {
      continue;
    }

    try {
      fs.unlinkSync(file);
      removed += 1;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  return removed;
}

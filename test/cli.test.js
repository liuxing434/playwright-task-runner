import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(repositoryRoot, 'src', 'cli.js');

function createWorkspace(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'task-runner-cli-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function invoke(directory, ...args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: directory,
    encoding: 'utf8',
  });
}

test('help prints the supported commands and invalid commands show usage', (t) => {
  const directory = createWorkspace(t);
  const help = invoke(directory, '--help');
  assert.equal(help.status, 0);
  for (const command of ['run', 'start', 'stop', 'status']) {
    assert.match(help.stdout, new RegExp(`\\b${command}\\b`));
  }

  const unknownCommand = invoke(directory, 'unknown');
  assert.equal(unknownCommand.status, 1);
  assert.match(unknownCommand.stderr, /Usage:/);

  const unknownOption = invoke(directory, 'status', '--other');
  assert.equal(unknownOption.status, 1);
  assert.match(unknownOption.stderr, /Usage:/);
});

test('start, status, and stop use files in the current working directory', (t) => {
  const directory = createWorkspace(t);
  const taskFile = path.join(directory, 'task.mjs');
  writeFileSync(taskFile, "export default { name: 'test-task', run() {} };\n");

  const start = invoke(directory, 'start', '--task', 'task.mjs');
  assert.equal(start.status, 0, start.stderr);
  assert.match(start.stdout, /^started \d+\n$/);

  const pidFile = path.join(directory, 'locks', 'supervisor.json');
  const stateFile = path.join(directory, 'state.json');
  const record = JSON.parse(readFileSync(pidFile, 'utf8'));
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  assert.equal(record.task, taskFile);
  assert.equal(typeof record.pid, 'number');
  assert.equal(state.status, 'running');
  assert.equal(state.pid, record.pid);
  assert.equal(invoke(directory, 'status').stdout, 'running\n');

  writeFileSync(pidFile, JSON.stringify({
    pid: process.pid,
    command: 'test',
    task: taskFile,
  }));
  const stop = invoke(directory, 'stop');
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(stop.stdout, `stopped ${process.pid}\n`);
  assert.equal(existsSync(pidFile), false);
  assert.equal(invoke(directory, 'status').stdout, 'idle\n');
});

test('start validates the task and run reports a missing task file', (t) => {
  const directory = createWorkspace(t);
  const invalidTask = path.join(directory, 'invalid.mjs');
  writeFileSync(invalidTask, "export default { name: 'invalid' };\n");

  const invalidStart = invoke(directory, 'start', '--task', 'invalid.mjs');
  assert.equal(invalidStart.status, 1);
  assert.match(invalidStart.stderr, /must export a task definition/);

  const missingTask = invoke(directory, 'run', '--task', 'missing.mjs');
  assert.equal(missingTask.status, 1);
  assert.match(missingTask.stderr, /Task file not found/);
});

test('stop with no pid file reports that the task is not running', (t) => {
  const directory = createWorkspace(t);
  const stop = invoke(directory, 'stop');
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(stop.stdout, 'not running\n');
});

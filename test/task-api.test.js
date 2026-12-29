import assert from 'node:assert/strict';
import test from 'node:test';
import { createLogger, isTaskDefinition, runTask } from '../src/tasks/task-api.js';

test('runs an object task with the supplied context', async () => {
  const context = { page: {}, log() {}, signal: undefined, state: {} };
  let received;
  const task = { name: 'example', run(value) { received = value; return 'done'; } };

  assert.equal(isTaskDefinition(task), true);
  assert.equal(await runTask(task, context), 'done');
  assert.equal(received, context);
});

test('accepts a function task and rejects invalid definitions', async () => {
  const task = async ({ state }) => state.value;
  assert.equal(isTaskDefinition(task), true);
  assert.equal(await runTask(task, { state: { value: 42 } }), 42);
  assert.equal(isTaskDefinition({ name: 'invalid' }), false);
  await assert.rejects(runTask({ name: 'invalid' }, {}), {
    name: 'TypeError',
    message: /must be a function or an object with a run function/,
  });
});

test('logs JSON and redacts credential-like data values', () => {
  const originalLog = console.log;
  let output;
  console.log = (line) => { output = line; };
  try {
    createLogger('test')('info', 'event', { apiKey: 'private-value', count: 1 });
  } finally {
    console.log = originalLog;
  }

  assert.deepEqual(JSON.parse(output), {
    ts: JSON.parse(output).ts,
    level: 'info',
    namespace: 'test',
    message: 'event',
    data: { apiKey: '[REDACTED]', count: 1 },
  });
  assert.equal(output.includes('private-value'), false);
});

#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './browser/launcher.js';
import { readJson, writeJson } from './core/state.js';
import { createLogger, isTaskDefinition, runTask } from './tasks/task-api.js';
import { isPidAlive, readPidFile, writePidFile } from './core/supervisor.js';

const usage = `Usage: playwright-task-runner <command> [options]

Commands:
  run [--task <file>]    Run a task
  start [--task <file>]  Record a task as started
  stop                   Stop a recorded task
  status                 Show task status
  help                   Show this help
`;

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));

function parseArguments(args) {
  const [command, ...options] = args;
  if (args.length === 1 && (command === 'help' || command === '--help' || command === '-h')) {
    return { command: 'help' };
  }
  if (!['run', 'start', 'stop', 'status'].includes(command)) {
    throw new Error(`Unknown command: ${command ?? '(missing)'}`);
  }

  let task;
  for (let index = 0; index < options.length; index += 1) {
    if (options[index] !== '--task') {
      throw new Error(`Unknown option: ${options[index]}`);
    }
    if (task !== undefined) {
      throw new Error('Option --task may only be specified once');
    }
    const value = options[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error('Option --task requires a file');
    }
    task = value;
    index += 1;
  }

  if (task !== undefined && !['run', 'start'].includes(command)) {
    throw new Error(`Option --task is not supported for ${command}`);
  }
  return { command, task };
}

function resolveTaskPath(task) {
  return task === undefined
    ? path.resolve(repositoryRoot, 'examples', 'demo-task.js')
    : path.resolve(process.cwd(), task);
}

async function loadTaskDefinition(taskPath) {
  if (!fs.existsSync(taskPath) || !fs.statSync(taskPath).isFile()) {
    throw new Error(`Task file not found: ${taskPath}`);
  }

  const taskModule = await import(pathToFileURL(taskPath).href);
  const definition = [taskModule.default, taskModule.task, taskModule]
    .find((candidate) => isTaskDefinition(candidate));
  if (!definition) {
    throw new TypeError('Task file must export a task definition or a default function');
  }
  return definition;
}

function getRuntimePaths() {
  const root = process.cwd();
  return {
    pidFile: path.join(root, 'locks', 'supervisor.json'),
    stateFile: path.join(root, 'state.json'),
  };
}

async function run(taskPath) {
  const definition = await loadTaskDefinition(taskPath);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await runTask(definition, {
      page,
      log: createLogger('task'),
      signal: new AbortController().signal,
      state: {},
    });
  } finally {
    await browser.close();
  }
}

function start(taskPath) {
  const { pidFile, stateFile } = getRuntimePaths();
  const pid = process.pid;
  const command = 'playwright-task-runner start';
  writePidFile(pidFile, pid, command);
  writeJson(pidFile, { ...readPidFile(pidFile), task: taskPath });
  writeJson(stateFile, {
    status: 'running',
    pid,
    startedAt: new Date().toISOString(),
  });
  process.stdout.write(`started ${pid}\n`);
}

function setIdle(stateFile) {
  writeJson(stateFile, { status: 'idle' });
}

function stop() {
  const { pidFile, stateFile } = getRuntimePaths();
  let record;
  try {
    record = readPidFile(pidFile);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    setIdle(stateFile);
    process.stdout.write('not running\n');
    return;
  }

  fs.unlinkSync(pidFile);
  setIdle(stateFile);
  if (isPidAlive(record.pid)) {
    process.stdout.write(`stopped ${record.pid}\n`);
  } else {
    process.stdout.write('not running\n');
  }
}

function status() {
  const { stateFile } = getRuntimePaths();
  const state = readJson(stateFile);
  process.stdout.write(`${state?.status === 'running' ? 'running' : 'idle'}\n`);
}

async function main(args) {
  let parsed;
  try {
    parsed = parseArguments(args);
  } catch (error) {
    process.stderr.write(`${usage}\nError: ${error.message}\n`);
    process.exitCode = 1;
    return;
  }

  if (parsed.command === 'help') {
    process.stdout.write(usage);
    return;
  }

  try {
    if (parsed.command === 'run') {
      await run(resolveTaskPath(parsed.task));
    } else if (parsed.command === 'start') {
      const taskPath = resolveTaskPath(parsed.task);
      await loadTaskDefinition(taskPath);
      start(taskPath);
    } else if (parsed.command === 'stop') {
      stop();
    } else {
      status();
    }
  } catch (error) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}

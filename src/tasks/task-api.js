const REDACTED = '[REDACTED]';
const sensitiveKey = /(?:api.?key|authorization|cookie|credential|password|secret|token|key$)/i;

function redact(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen));
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      sensitiveKey.test(key) ? REDACTED : redact(item, seen),
    ]),
  );
}

export function createLogger(namespace) {
  return (level, message, data = undefined) => {
    const entry = {
      ts: new Date().toISOString(),
      level,
      namespace,
      message,
      data: data === undefined ? null : redact(data),
    };
    console.log(JSON.stringify(entry));
  };
}

export function isTaskDefinition(value) {
  return typeof value === 'function'
    || (value !== null && typeof value === 'object' && typeof value.run === 'function');
}

export async function runTask(definition, context) {
  const run = typeof definition === 'function' ? definition : definition?.run;
  if (typeof run !== 'function') {
    throw new TypeError('Task definition must be a function or an object with a run function');
  }
  return run(context);
}

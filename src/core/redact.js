export const SENSITIVE_KEYS = [
  'password',
  'passwd',
  'token',
  'secret',
  'key',
  'authorization',
  'cookie',
  'session',
];

const REDACTED = '[REDACTED]';
const CIRCULAR = '[Circular]';

function isSensitiveKey(key, sensitiveKeys) {
  const normalizedKey = String(key).toLowerCase();
  return sensitiveKeys.some((sensitiveKey) =>
    normalizedKey.includes(String(sensitiveKey).toLowerCase()),
  );
}

function redactString(value) {
  return value
    .replace(/\bsk-[A-Za-z0-9_-]+\b/gi, REDACTED)
    .replace(/\bBearer\s+\S+/gi, `Bearer ${REDACTED}`)
    .replace(/\b\d{11}\b/g, REDACTED);
}

function capString(value, maxLen) {
  if (typeof maxLen !== 'number' || !Number.isFinite(maxLen) || maxLen < 0) {
    return value;
  }

  return value.slice(0, Math.floor(maxLen));
}

export function redact(value, options = {}) {
  const sensitiveKeys = options.sensitiveKeys ?? SENSITIVE_KEYS;

  if (typeof value === 'string') {
    return redactString(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      typeof item === 'string' ? redactString(item) : item,
    );
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      isSensitiveKey(key, sensitiveKeys)
        ? REDACTED
        : typeof item === 'string'
          ? redactString(item)
          : item,
    ]),
  );
}

export function redactDeep(value, options = {}) {
  const sensitiveKeys = options.sensitiveKeys ?? SENSITIVE_KEYS;
  const seen = new WeakSet();

  function visit(item) {
    if (typeof item === 'string') {
      return capString(redactString(item), options.maxLen);
    }

    if (item === null || typeof item !== 'object') {
      return item;
    }

    if (seen.has(item)) {
      return capString(CIRCULAR, options.maxLen);
    }
    seen.add(item);

    if (Array.isArray(item)) {
      return item.map(visit);
    }

    return Object.fromEntries(
      Object.entries(item).map(([key, nestedValue]) => [
        key,
        isSensitiveKey(key, sensitiveKeys)
          ? capString(REDACTED, options.maxLen)
          : visit(nestedValue),
      ]),
    );
  }

  return visit(value);
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type LogFields = Record<string, unknown>;

const SECRET_KEY_PATTERN = /(api[_-]?key|secret|password|token|authorization)/i;

export function logInfo(event: string, fields: LogFields = {}) {
  writeLog('info', event, fields);
}

export function logWarn(event: string, fields: LogFields = {}) {
  writeLog('warn', event, fields);
}

export function logError(event: string, fields: LogFields = {}) {
  writeLog('error', event, fields);
}

export function createLogEntry(
  level: LogLevel,
  event: string,
  fields: LogFields = {}
): { level: LogLevel; event: string; timestamp: string } & LogFields {
  return {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...redactFields(fields)
  };
}

function writeLog(level: LogLevel, event: string, fields: LogFields) {
  const entry = JSON.stringify(createLogEntry(level, event, fields));

  if (level === 'error') {
    console.error(entry);
    return;
  }

  if (level === 'warn') {
    console.warn(entry);
    return;
  }

  console.log(entry);
}

function redactFields(fields: LogFields): LogFields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      SECRET_KEY_PATTERN.test(key) ? '[REDACTED]' : redactValue(value)
    ])
  );
}

function redactValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(redactValue);
  }

  return redactFields(value as LogFields);
}

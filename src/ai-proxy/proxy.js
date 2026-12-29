import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const CHAT_PATH = '/v1/chat/completions';
const MODELS_PATH = '/v1/models';

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function hasValidKey(request, apiKey) {
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '');
  if (!match) {
    return false;
  }
  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(apiKey);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function readBody(request, response, maxBodyBytes) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    let exceeded = false;

    request.on('data', (chunk) => {
      if (exceeded) {
        return;
      }
      size += chunk.length;
      if (size > maxBodyBytes) {
        exceeded = true;
        sendJson(response, 413, { error: 'Request body too large' });
        request.resume();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (!exceeded) {
        resolve(Buffer.concat(chunks));
      }
    });
    request.on('error', () => {
      if (!exceeded) {
        sendJson(response, 400, { error: 'Unable to read request body' });
        resolve(null);
      }
    });
  });
}

export async function createProxy({ apiKey, port = 8787, maxBodyBytes = 1_000_000 } = {}) {
  if (typeof apiKey !== 'string' || apiKey.length === 0) {
    throw new TypeError('A non-empty apiKey is required');
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError('port must be an integer between 0 and 65535');
  }
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 0) {
    throw new RangeError('maxBodyBytes must be a non-negative integer');
  }

  const server = createServer(async (request, response) => {
    const isChat = request.method === 'POST' && request.url === CHAT_PATH;
    const isModels = request.method === 'GET' && request.url === MODELS_PATH;
    if (!isChat && !isModels) {
      sendJson(response, 404, { error: 'Not found' });
      request.resume();
      return;
    }
    if (!hasValidKey(request, apiKey)) {
      sendJson(response, 401, { error: 'Unauthorized' });
      request.resume();
      return;
    }
    if (isModels) {
      sendJson(response, 200, { object: 'list', data: [] });
      return;
    }

    const contentLength = Number(request.headers['content-length']);
    if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
      sendJson(response, 413, { error: 'Request body too large' });
      request.resume();
      return;
    }

    const body = await readBody(request, response, maxBodyBytes);
    if (body === null) {
      return;
    }
    try {
      const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': request.headers['content-type'] ?? 'application/json',
        },
        body,
      });
      response.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
      });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      sendJson(response, 502, { error: 'Upstream request failed' });
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address();
  return {
    server,
    port: typeof address === 'object' && address !== null ? address.port : port,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    }),
  };
}

export const startProxy = createProxy;

export async function stopProxy(proxy) {
  if (proxy && typeof proxy.close === 'function') {
    await proxy.close();
  }
}

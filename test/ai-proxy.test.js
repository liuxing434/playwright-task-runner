import assert from 'node:assert/strict';
import test from 'node:test';
import { createProxy } from '../src/ai-proxy/proxy.js';

test('restricts proxy routes and checks bearer credentials', async (t) => {
  const proxy = await createProxy({ apiKey: 'test-key', port: 0 });
  t.after(() => proxy.close());
  const baseUrl = `http://127.0.0.1:${proxy.port}`;

  const missingKey = await fetch(`${baseUrl}/v1/models`);
  assert.equal(missingKey.status, 401);
  const wrongKey = await fetch(`${baseUrl}/v1/models`, {
    headers: { authorization: 'Bearer wrong-key' },
  });
  assert.equal(wrongKey.status, 401);
  const unknownPath = await fetch(`${baseUrl}/not-allowed`, {
    headers: { authorization: 'Bearer test-key' },
  });
  assert.equal(unknownPath.status, 404);
  const validModels = await fetch(`${baseUrl}/v1/models`, {
    headers: { authorization: 'Bearer test-key' },
  });
  assert.equal(validModels.status, 200);
  assert.deepEqual(await validModels.json(), { object: 'list', data: [] });
});

test('rejects request bodies above the configured limit', async (t) => {
  const proxy = await createProxy({ apiKey: 'test-key', port: 0, maxBodyBytes: 4 });
  t.after(() => proxy.close());

  const response = await fetch(`http://127.0.0.1:${proxy.port}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: 'Bearer test-key' },
    body: '12345',
  });
  assert.equal(response.status, 413);
});

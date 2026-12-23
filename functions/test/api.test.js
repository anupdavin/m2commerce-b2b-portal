import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { createApp } from '../src/index.js';

const secret = 'unit-test-key-that-is-long-enough';
const docsByCollection = {
  skus: [{
    id: 'SKU-1',
    title: 'Sample product',
    category: 'General',
    image: 'https://example.test/image.png',
    complianceStatus: 'In Review',
    proposedQty: 42,
    sellingPriceInr: '999',
    cacInr: '180',
    rtoRatePct: '12'
  }]
};
const db = {
  collection(name) {
    return {
      orderBy() { return this; },
      limit() { return this; },
      async get() {
        return { docs: (docsByCollection[name] || []).map(data => ({ data: () => data })) };
      }
    };
  }
};
const server = createServer(createApp({ db, getApiKey: () => secret }));
let baseUrl;

before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => new Promise(resolve => server.close(resolve)));

test('health and OpenAPI are public and do not expose the key', async () => {
  const health = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok', apiVersion: 'v1', authConfigured: true });
  const schema = await fetch(`${baseUrl}/api/v1/openapi.json`);
  assert.equal(schema.status, 200);
  assert.equal((await schema.json()).openapi, '3.1.0');
});

test('protected routes reject absent and invalid bearer keys', async () => {
  const absent = await fetch(`${baseUrl}/api/v1/products`);
  assert.equal(absent.status, 401);
  const invalid = await fetch(`${baseUrl}/api/v1/products`, { headers: { Authorization: 'Bearer wrong' } });
  assert.equal(invalid.status, 401);
});

test('product API omits SKU unit economics and buyer risk fields', async () => {
  const response = await fetch(`${baseUrl}/api/v1/products`, { headers: { Authorization: `Bearer ${secret}` } });
  assert.equal(response.status, 200);
  const item = (await response.json()).data[0];
  assert.deepEqual(item, {
    id: 'SKU-1',
    name: 'Sample product',
    category: 'General',
    image: 'https://example.test/image.png',
    status: 'In Review'
  });
});

test('inventory updates reject negative or fractional counts', async () => {
  const negative = await fetch(`${baseUrl}/api/v1/inventory/SKU-1`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ onHand: -1 })
  });
  assert.equal(negative.status, 422);
  const fractional = await fetch(`${baseUrl}/api/v1/inventory/SKU-1`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reserved: 1.5 })
  });
  assert.equal(fractional.status, 422);
});

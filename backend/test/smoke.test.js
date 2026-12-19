const { test } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

require('dotenv').config();

const app = require('../src/app');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('health endpoint returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.deepStrictEqual(body, { ok: true });
});

test('categories endpoint returns a list', async () => {
  const res = await fetch(`${baseUrl}/api/shops/categories`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body));
  assert.ok(body.length > 0);
  assert.ok(body[0].name);
});

test('admin login rejects bad credentials', async () => {
  const res = await fetch(`${baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nope@example.com', password: 'wrong' }),
  });
  assert.ok(res.status >= 400 && res.status < 500);
});

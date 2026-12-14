// Handler tests for the paths that never reach the database (method and input checks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import messages from '../api/messages.js';
import health from '../api/health.js';

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
}

test('messages: unknown method answers 405 with Allow', async () => {
  const res = fakeRes();
  await messages({ method: 'DELETE', query: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, 'GET, POST');
  assert.ok(res.body.error);
});

test('messages: bad limit answers 400', async () => {
  const res = fakeRes();
  await messages({ method: 'GET', query: { limit: '500' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /limit/);
});

test('messages: invalid POST answers 400', async () => {
  const res = fakeRes();
  await messages({ method: 'POST', query: {}, body: { name: '', message: 'hi' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'name is required');
});

test('messages: honeypot POST answers 201 without saving', async () => {
  const res = fakeRes();
  await messages({ method: 'POST', query: {}, body: { name: 'A', message: 'b', website: 'x' } }, res);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body, {});
});

test('health: unknown method answers 405', async () => {
  const res = fakeRes();
  await health({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
});

test('health: no database answers 503', async () => {
  const saved = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const res = fakeRes();
  await health({ method: 'GET' }, res);
  if (saved !== undefined) process.env.DATABASE_URL = saved;
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { ok: false, db: false });
});

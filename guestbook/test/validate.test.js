import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMessage, parseLimit, parseBody, NAME_MAX, MESSAGE_MAX } from '../lib/validate.js';

test('accepts a valid message and trims it', () => {
  assert.deepEqual(validateMessage({ name: '  Asha ', message: ' Hello team!  ' }), {
    value: { name: 'Asha', message: 'Hello team!' }
  });
});

test('accepts a JSON string body', () => {
  assert.deepEqual(validateMessage('{"name":"Ravi","message":"Hi"}'), {
    value: { name: 'Ravi', message: 'Hi' }
  });
});

test('rejects a missing or malformed body', () => {
  for (const body of [undefined, null, '', 'not json', '[1]', 42, []]) {
    assert.ok(validateMessage(body).error, `body ${JSON.stringify(body)}`);
  }
});

test('rejects missing, blank and non-text fields', () => {
  assert.equal(validateMessage({ message: 'x' }).error, 'name is required');
  assert.equal(validateMessage({ name: '   ', message: 'x' }).error, 'name is required');
  assert.equal(validateMessage({ name: 5, message: 'x' }).error, 'name must be text');
  assert.equal(validateMessage({ name: 'A' }).error, 'message is required');
  assert.equal(validateMessage({ name: 'A', message: '\n\t ' }).error, 'message is required');
  assert.equal(validateMessage({ name: 'A', message: { a: 1 } }).error, 'message must be text');
});

test('enforces length limits in characters, not bytes', () => {
  assert.ok(validateMessage({ name: 'a'.repeat(NAME_MAX), message: 'x' }).value);
  assert.ok(validateMessage({ name: 'a'.repeat(NAME_MAX + 1), message: 'x' }).error);
  assert.ok(validateMessage({ name: 'A', message: 'é'.repeat(MESSAGE_MAX) }).value);
  assert.ok(validateMessage({ name: 'A', message: '😀'.repeat(MESSAGE_MAX) }).value);
  assert.ok(validateMessage({ name: 'A', message: '😀'.repeat(MESSAGE_MAX + 1) }).error);
});

test('rejects NUL characters that Postgres text cannot store', () => {
  assert.ok(validateMessage({ name: 'A\u0000B', message: 'x' }).error);
});

test('flags a filled honeypot as spam', () => {
  assert.deepEqual(validateMessage({ name: 'A', message: 'x', website: 'http://spam' }), { spam: true });
  assert.ok(validateMessage({ name: 'A', message: 'x', website: '' }).value);
});

test('parses the limit query value', () => {
  assert.deepEqual(parseLimit(undefined), { value: 50 });
  assert.deepEqual(parseLimit(''), { value: 50 });
  assert.deepEqual(parseLimit('1'), { value: 1 });
  assert.deepEqual(parseLimit('100'), { value: 100 });
  for (const raw of ['0', '101', '-1', '1.5', 'abc', '1e2', ['5', '6'], '9999']) {
    assert.ok(parseLimit(raw).error, `limit ${JSON.stringify(raw)}`);
  }
});

test('parseBody returns plain objects only', () => {
  assert.deepEqual(parseBody({ a: 1 }), { a: 1 });
  assert.equal(parseBody('null'), null);
  assert.equal(parseBody('"text"'), null);
});

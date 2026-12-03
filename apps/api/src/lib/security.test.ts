import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { escapeHtml, isOwnUpload, isValidPaystackSignature } from './security.js';

test('paystack signature', () => {
  const sig = createHmac('sha512', 'k').update('{}').digest('hex');
  assert.ok(isValidPaystackSignature('{}', sig, 'k'));
  assert.ok(!isValidPaystackSignature('{"a":1}', sig, 'k'));
  assert.ok(!isValidPaystackSignature('{}', undefined, 'k'));
  assert.ok(!isValidPaystackSignature('{}', sig, ''));
});

test('upload names', () => {
  assert.ok(isOwnUpload('u1_17_abc.png', 'u1'));
  assert.ok(!isOwnUpload('u1_/../../.env', 'u1'));
  assert.ok(!isOwnUpload('u12_17_abc.png', 'u1'));
});

test('html escaping', () => {
  assert.equal(escapeHtml('<a "b">'), '&#60;a &#34;b&#34;&#62;');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCustomer, isProfessional } from './roles.js';

test('roles assigned at sign-up are recognised', () => {
  assert.ok(isProfessional('worker') && isCustomer('user'));
  assert.ok(!isProfessional('user') && !isCustomer('worker') && !isCustomer('admin'));
});

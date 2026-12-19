import assert from 'node:assert/strict';
import test from 'node:test';
import { planShots } from '../frontend/lib/academy/shot-count';

test('shot planner counts the usable duration that is still missing', () => {
  assert.equal(planShots('180', '0', '6')?.count, 30);
  assert.equal(planShots('180', '60', '6')?.count, 20);
  assert.equal(planShots('180', '59.9', '6')?.count, 21);
  assert.equal(planShots('0,4', '0.1', '0,1')?.count, 3);
  assert.equal(planShots('60', '0', '2,5')?.count, 24);
  assert.deepEqual(planShots('180', '200', '6'), { seconds: 0, count: 0, fraction: 1 });
  for (const value of ['0', '', '-1', '1e3', '2.345', 'Infinity', '42 s', '0x17']) {
    assert.equal(planShots(value, '60', '6'), null);
    assert.equal(planShots('180', '60', value), null);
  }
  assert.equal(planShots('180', '', '6'), null);
});

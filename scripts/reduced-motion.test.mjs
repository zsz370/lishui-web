import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAnimatePortrait } from '../src/services/useReducedMotion.js';

test('减少动态偏好下数字人回退静态海报', () => {
  assert.equal(shouldAnimatePortrait(true, '/assets/personas/idle.webp'), false);
  assert.equal(shouldAnimatePortrait(false, '/assets/personas/idle.webp'), true);
  assert.equal(shouldAnimatePortrait(false, undefined), false);
});

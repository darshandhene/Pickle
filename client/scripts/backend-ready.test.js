import assert from 'node:assert/strict';
import test from 'node:test';
import { waitForBackend } from '../src/lib/backendReady.js';

test('retry cold responses until Pickle is ready', async () => {
  let attempts = 0;
  const result = await waitForBackend(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('network warming up');
    return attempts === 3;
  }, new AbortController().signal, { timeoutMs: 1000, intervalMs: 1 });
  assert.equal(result, true);
  assert.equal(attempts, 3);
});

test('stop after the configured deadline', async () => {
  const result = await waitForBackend(async () => false, new AbortController().signal, { timeoutMs: 10, intervalMs: 2 });
  assert.equal(result, false);
});

test('abort outstanding work when the check is cancelled', async () => {
  const controller = new AbortController();
  const result = await waitForBackend(async () => {
    controller.abort();
    return false;
  }, controller.signal, { timeoutMs: 1000, intervalMs: 1 });
  assert.equal(result, false);
});

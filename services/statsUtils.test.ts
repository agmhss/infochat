import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAppStats, buildInitialStatsPayload } from './statsUtils';

test('parseAppStats returns valid non-negative integers from document data', () => {
  assert.deepEqual(parseAppStats({ visitorCount: 42, replyCount: 17 }), {
    visitorCount: 42,
    replyCount: 17,
  });
});

test('parseAppStats safely handles missing, null, negative, or malformed fields', () => {
  assert.deepEqual(parseAppStats(null), { visitorCount: 0, replyCount: 0 });
  assert.deepEqual(parseAppStats(undefined), { visitorCount: 0, replyCount: 0 });
  assert.deepEqual(parseAppStats({ visitorCount: -5, replyCount: 'abc' }), {
    visitorCount: 0,
    replyCount: 0,
  });
  assert.deepEqual(parseAppStats({ visitorCount: 3.9, replyCount: NaN }), {
    visitorCount: 3,
    replyCount: 0,
  });
});

test('buildInitialStatsPayload builds compliant 3-field payloads for visitorCount and replyCount', () => {
  const sentinel = { __type: 'serverTimestamp' };

  const visitorPayload = buildInitialStatsPayload('visitorCount', sentinel);
  assert.deepEqual(Object.keys(visitorPayload).sort(), ['replyCount', 'updatedAt', 'visitorCount']);
  assert.equal(visitorPayload.visitorCount, 1);
  assert.equal(visitorPayload.replyCount, 0);
  assert.equal(visitorPayload.updatedAt, sentinel);

  const replyPayload = buildInitialStatsPayload('replyCount', sentinel);
  assert.deepEqual(Object.keys(replyPayload).sort(), ['replyCount', 'updatedAt', 'visitorCount']);
  assert.equal(replyPayload.visitorCount, 0);
  assert.equal(replyPayload.replyCount, 1);
  assert.equal(replyPayload.updatedAt, sentinel);
});

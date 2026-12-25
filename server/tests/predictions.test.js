import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getRunsBucket,
  scorePrediction,
  isPredictionOpen,
  getNextOpenOver,
  createInitialMatchState,
  applyDelivery,
} from '../src/cricket/scoring.js';

describe('Predictions Scoring & Locking', () => {
  it('maps runs into correct buckets', () => {
    assert.equal(getRunsBucket(0), '0-5');
    assert.equal(getRunsBucket(5), '0-5');
    assert.equal(getRunsBucket(6), '6-10');
    assert.equal(getRunsBucket(10), '6-10');
    assert.equal(getRunsBucket(11), '11+');
    assert.equal(getRunsBucket(24), '11+');
  });

  it('scores 10 for exact, 3 for adjacent, 0 for opposite bucket', () => {
    assert.deepEqual(scorePrediction('0-5', 4), { actualBucket: '0-5', points: 10, outcome: 'exact' });
    assert.deepEqual(scorePrediction('6-10', 4), { actualBucket: '0-5', points: 3, outcome: 'close' });
    assert.deepEqual(scorePrediction('11+', 4), { actualBucket: '0-5', points: 0, outcome: 'miss' });

    assert.deepEqual(scorePrediction('6-10', 8), { actualBucket: '6-10', points: 10, outcome: 'exact' });
    assert.deepEqual(scorePrediction('0-5', 8), { actualBucket: '6-10', points: 3, outcome: 'close' });
    assert.deepEqual(scorePrediction('11+', 8), { actualBucket: '6-10', points: 3, outcome: 'close' });

    assert.deepEqual(scorePrediction('11+', 14), { actualBucket: '11+', points: 10, outcome: 'exact' });
    assert.deepEqual(scorePrediction('6-10', 14), { actualBucket: '11+', points: 3, outcome: 'close' });
    assert.deepEqual(scorePrediction('0-5', 14), { actualBucket: '11+', points: 0, outcome: 'miss' });
  });

  it('locks predictions immediately once the first ball of the over is bowled (even wide)', () => {
    let state = createInitialMatchState('demo', 20, 1);
    assert.equal(isPredictionOpen(state, 1, 1).open, true);
    assert.deepEqual(getNextOpenOver(state), { innings: 1, over: 1 });

    // Wide on very first ball of over 1 still starts & locks over 1
    state = applyDelivery(state, 1, { extraType: 'wide', runs: 0 }).state;
    assert.equal(isPredictionOpen(state, 1, 1).open, false);
    assert.equal(isPredictionOpen(state, 1, 2).open, true);
    assert.deepEqual(getNextOpenOver(state), { innings: 1, over: 2 });
  });
});

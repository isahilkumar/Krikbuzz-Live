import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOvers,
  calculateRunRate,
  createInitialMatchState,
  applyDelivery,
  buildScorecardView,
} from '../src/cricket/scoring.js';

describe('Cricket Scoring Engine', () => {
  it('formats overs using legal balls only', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(1), '0.1');
    assert.equal(formatOvers(5), '0.5');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(7), '1.1');
    assert.equal(formatOvers(120), '20.0');
  });

  it('calculates run rate accurately', () => {
    assert.equal(calculateRunRate(0, 0), 0);
    assert.equal(calculateRunRate(12, 6), 12);
    assert.equal(calculateRunRate(15, 10), 9);
    assert.equal(calculateRunRate(10, 12), 5);
  });

  it('does NOT count wides and no-balls as legal balls', () => {
    let state = createInitialMatchState('demo', 2, 1);

    // Wide (+1 extra, 0 legal balls)
    let r = applyDelivery(state, 1, { extraType: 'wide', runs: 0 });
    state = r.state;
    assert.equal(r.ball.legalBall, false);
    assert.equal(r.ball.totalRuns, 1);
    assert.equal(r.ball.legalBalls, 0);
    assert.equal(r.ball.overs, '0.0');

    // No-ball with 4 off the bat (+5 total, 0 legal balls)
    r = applyDelivery(state, 2, { extraType: 'noball', runs: 4 });
    state = r.state;
    assert.equal(r.ball.legalBall, false);
    assert.equal(r.ball.totalRuns, 6);
    assert.equal(r.ball.batsmanRuns, 4);
    assert.equal(r.ball.extras, 1);
    assert.equal(r.ball.legalBalls, 0);
    assert.equal(r.ball.overs, '0.0');

    // 1 legal delivery -> 0.1
    r = applyDelivery(state, 3, { runs: 2 });
    state = r.state;
    assert.equal(r.ball.legalBall, true);
    assert.equal(r.ball.totalRuns, 8);
    assert.equal(r.ball.legalBalls, 1);
    assert.equal(r.ball.overs, '0.1');
  });

  it('rotates strike on odd runs and at end of over', () => {
    let state = createInitialMatchState('demo', 2, 1);
    const opener1 = state.inningsData[1].striker;
    const opener2 = state.inningsData[1].nonStriker;

    // Single rotates strike
    let r = applyDelivery(state, 1, { runs: 1 });
    state = r.state;
    assert.equal(state.inningsData[1].striker, opener2);
    assert.equal(state.inningsData[1].nonStriker, opener1);

    // Complete over with 5 dot balls -> end of over rotates back to opener1
    for (let i = 2; i <= 6; i++) {
      r = applyDelivery(state, i, { runs: 0 });
      state = r.state;
    }
    assert.equal(state.inningsData[1].legalBalls, 6);
    assert.equal(state.inningsData[1].striker, opener1);
    assert.ok(r.events.completedOver);
    assert.equal(r.events.completedOver.over, 1);
    assert.equal(r.events.completedOver.runs, 1);
  });

  it('handles wickets, next batter, and innings transition accurately', () => {
    let state = createInitialMatchState('demo', 1, 1); // 1-over innings
    const opener1 = state.inningsData[1].striker;

    // Ball 1: Wicket
    let r = applyDelivery(state, 1, { runs: 0, isWicket: true, dismissalType: 'bowled' });
    state = r.state;
    assert.equal(r.ball.isWicket, true);
    assert.equal(state.inningsData[1].wickets, 1);
    assert.notEqual(state.inningsData[1].striker, opener1);
    assert.equal(state.inningsData[1].batters[opener1].out, true);
    assert.ok(r.events.wicket);

    // Finish over (5 more balls with 2 runs each = 10 runs total)
    for (let i = 2; i <= 6; i++) {
      r = applyDelivery(state, i, { runs: 2 });
      state = r.state;
    }
    assert.ok(r.events.inningsEnded);
    assert.equal(state.innings, 2);
    assert.equal(state.target, 11);

    // Chase target in innings 2
    r = applyDelivery(state, 7, { runs: 6 });
    state = r.state;
    r = applyDelivery(state, 8, { runs: 6 });
    state = r.state;
    assert.equal(state.status, 'completed');
    assert.ok(r.events.matchEnded);
    assert.ok(state.result.includes('Australia won'));

    const sc = buildScorecardView(state);
    assert.equal(sc.innings1.totalRuns, 10);
    assert.equal(sc.innings2.totalRuns, 12);
  });
});

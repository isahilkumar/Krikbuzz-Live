import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { moderateChatMessage } from '../src/ai/moderation.js';
import { buildGroundedCommentary, buildCommentaryStyles } from '../src/ai/commentary.js';
import { answerMatchQuestion } from '../src/ai/askMatch.js';
import { generateInningsSummary } from '../src/ai/inningsSummary.js';
import { calculateWinProbability, buildMomentumData } from '../src/cricket/analytics.js';
import { createInitialMatchState, applyDelivery } from '../src/cricket/scoring.js';

describe('AI Moderation, Commentary & Ask the Match', () => {
  it('blocks abusive, harassing, obfuscated, and spam messages', async () => {
    const blockedCases = [
      'You are such an idiot!',
      'f*ck this bowler',
      'I will kill you',
      'free crypto click here to win',
      'aaaaaaaaaaaaaa',
    ];
    for (const msg of blockedCases) {
      const res = await moderateChatMessage(msg);
      assert.equal(res.allowed, false, `Expected "${msg}" to be blocked`);
    }
  });

  it('allows normal cricket cheering and banter', async () => {
    const allowedCases = [
      'What a magnificent cover drive by Kohli!',
      'Bumrah is bowling absolute fire today!',
      'Australia need a wicket right now',
      'Let us go India!! 🔥',
    ];
    for (const msg of allowedCases) {
      const res = await moderateChatMessage(msg);
      assert.equal(res.allowed, true, `Expected "${msg}" to be allowed`);
    }
  });

  it('generates grounded commentary in 4 personalities containing only true delivery facts', () => {
    const state = createInitialMatchState('demo', 20, 1);
    const { ball } = applyDelivery(state, 1, { runs: 6 });
    const line = buildGroundedCommentary(ball);
    assert.ok(line.includes(ball.batsman));
    assert.ok(line.includes(ball.bowler));
    assert.ok(line.includes('6/0'));

    const styles = buildCommentaryStyles(ball);
    assert.ok(styles.pro && styles.funny && styles.fan && styles.analyst);
  });

  it('computes transparent statistical win probability summing to 100 and momentum data', () => {
    let state = createInitialMatchState('demo', 20, 1);
    for (let i = 1; i <= 6; i++) {
      state = applyDelivery(state, i, { runs: 2 }).state;
    }
    const wp = calculateWinProbability(state);
    assert.equal(wp.teamAPct + wp.teamBPct, 100);
    assert.ok(wp.teamAPct > 50);

    const mom = buildMomentumData(state);
    assert.equal(mom.innings1.length, 1);
    assert.equal(mom.innings1[0].runs, 12);
    assert.equal(mom.highestOver.over, 1);
  });

  it('G2: generates an innings summary with exactly 3 grounded highlights', async () => {
    let state = createInitialMatchState('demo', 1, 1);
    for (let i = 1; i <= 6; i++) {
      state = applyDelivery(state, i, { runs: i === 1 ? 6 : i === 2 ? 4 : 1 }).state;
    }
    const res = await generateInningsSummary(state.inningsData[1], 1);
    assert.ok(typeof res.summary === 'string' && res.summary.includes('14/0'));
    assert.equal(res.highlights.length, 3);
  });

  it('answers top scorer & run rate accurately from stored match data', async () => {
    let state = createInitialMatchState('demo', 20, 1);
    const balls = [];
    const deliveries = [{ runs: 6 }, { runs: 4 }, { runs: 2 }, { runs: 1 }, { runs: 0 }, { runs: 4 }];
    deliveries.forEach((d, idx) => {
      const out = applyDelivery(state, idx + 1, d);
      state = out.state;
      balls.push(out.ball);
    });

    const match = { id: 'demo', title: 'IND vs AUS', venue: 'Wankhede', state };

    const topQ = await answerMatchQuestion('Who is the top scorer?', match, balls);
    assert.equal(topQ.refused, false);
    assert.ok(topQ.answer.includes('Rohit Sharma'));
    assert.ok(topQ.answer.includes('13'));

    const crrQ = await answerMatchQuestion('What is the current run rate?', match, balls);
    assert.equal(crrQ.refused, false);
    assert.ok(crrQ.answer.includes('17'));

    const boundQ = await answerMatchQuestion('How many sixes so far?', match, balls);
    assert.equal(boundQ.refused, false);
    assert.ok(boundQ.answer.includes('1 six'));

    for (const q of [
      'What is the winning probability?',
      'Top performer',
      'Analyze current match',
      'Compare both teams',
      'Current match situation',
    ]) {
      const r = await answerMatchQuestion(q, match, balls);
      assert.equal(r.refused, false, `Expected "${q}" to be answered, got refusal: ${r.answer}`);
    }
  });

  it('refuses questions the stored match data cannot answer', async () => {
    const state = createInitialMatchState('demo', 20, 1);
    const match = { id: 'demo', title: 'IND vs AUS', venue: 'Wankhede', state };

    const weather = await answerMatchQuestion('What is the weather forecast tomorrow?', match, []);
    assert.equal(weather.refused, true);

    const salary = await answerMatchQuestion('What is Virat Kohli salary?', match, []);
    assert.equal(salary.refused, true);

    const code = await answerMatchQuestion('Write python code to sort a list', match, []);
    assert.equal(code.refused, true);
  });
});

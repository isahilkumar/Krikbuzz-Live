import crypto from 'node:crypto';
import { DISMISSAL_TYPES } from './data.js';
import { buildScorecardView } from './scoring.js';
import { buildMatchInsights, calculateWinProbability } from './analytics.js';
import { generateBallCommentary } from '../ai/commentary.js';
import { generateInningsSummary } from '../ai/inningsSummary.js';
import { config } from '../config.js';

/**
 * Generates realistic T20 ball outcomes weighted by match phase.
 */
function pickRealisticDelivery(state) {
  const inn = state?.inningsData?.[state.innings];
  const overNum = inn ? Math.floor(inn.legalBalls / 6) + 1 : 1;
  const isDeath = overNum >= Math.max(15, (state?.oversPerInnings || 20) - 4);
  const isPowerplay = overNum <= 6;

  const r = Math.random();
  // Extras (~6%)
  if (r < 0.035) return { extraType: 'wide', runs: 0 };
  if (r < 0.05) return { extraType: 'noball', runs: Math.random() < 0.4 ? 1 : 0 };
  if (r < 0.06) return { extraType: Math.random() < 0.5 ? 'bye' : 'legbye', runs: 1 };

  // Wicket (~5.5% normal, ~8% death)
  const wicketThreshold = isDeath ? 0.14 : 0.115;
  if (r < wicketThreshold) {
    return {
      runs: 0,
      isWicket: true,
      dismissalType: DISMISSAL_TYPES[Math.floor(Math.random() * DISMISSAL_TYPES.length)],
    };
  }

  // Runs distribution
  const p = Math.random();
  if (isDeath) {
    if (p < 0.18) return { runs: 0 };
    if (p < 0.46) return { runs: 1 };
    if (p < 0.58) return { runs: 2 };
    if (p < 0.80) return { runs: 4 };
    return { runs: 6 };
  }
  if (isPowerplay) {
    if (p < 0.30) return { runs: 0 };
    if (p < 0.60) return { runs: 1 };
    if (p < 0.70) return { runs: 2 };
    if (p < 0.73) return { runs: 3 };
    if (p < 0.90) return { runs: 4 };
    return { runs: 6 };
  }
  if (p < 0.28) return { runs: 0 };
  if (p < 0.64) return { runs: 1 };
  if (p < 0.75) return { runs: 2 };
  if (p < 0.78) return { runs: 3 };
  if (p < 0.91) return { runs: 4 };
  return { runs: 6 };
}

/**
 * Coordinates the always-live demo match simulator and admin-triggered deliveries.
 * Ensures:
 *   - Ball is persisted & broadcast immediately (AI commentary runs async, never blocks!)
 *   - Predictions are scored and leaderboard broadcast when an over finishes
 *   - G2 innings summary with 3 highlights is generated & broadcast when an innings finishes
 *   - Demo match loops forever while keeping `seq` strictly increasing
 */
export function createMatchSimulator({ repo, wsHub }) {
  let timer = null;
  let running = false;
  let paused = false;
  let inFlight = false;
  let loopCooldownTicks = 0;

  const bowlOneBall = async (matchId, explicitDelivery = null) => {
    const match = await repo.getMatch(matchId);
    if (!match) return null;

    // For demo match: if completed on previous ball, start a fresh cycle keeping seq increasing
    const delivery = explicitDelivery || pickRealisticDelivery(match.state);
    const result = await repo.recordDelivery(matchId, delivery);
    if (!result) return null;

    const { ball, state, events, scoredPredictions } = result;
    const scorecard = buildScorecardView(state);
    const winProbability = calculateWinProbability(state);

    // 1. Immediately broadcast the ball + scorecard + winProbability (NEVER wait for AI commentary!)
    await wsHub.broadcast(matchId, {
      ...ball,
      scorecard,
      winProbability,
    });

    // 1b. Boundary celebration event (4 or 6)
    if (!ball.isWicket && (ball.batsmanRuns === 4 || ball.batsmanRuns === 6)) {
      await wsHub.broadcast(matchId, {
        type: 'boundary',
        matchId,
        seq: ball.seq,
        runs: ball.batsmanRuns,
        batsman: ball.batsman,
        bowler: ball.bowler,
        over: ball.displayOver,
        score: `${ball.totalRuns}/${ball.wickets}`,
      });
    }

    // 2. Broadcast wicket event for instant UI/push alerts
    if (events.wicket) {
      await wsHub.broadcast(matchId, {
        type: 'wicket',
        matchId,
        seq: ball.seq,
        ...events.wicket,
      });
    }

    // 3. Broadcast updated leaderboard if an over completed & predictions scored
    if (events.completedOver) {
      const leaderboard = await repo.getLeaderboard(matchId, 30);
      await wsHub.broadcast(matchId, {
        type: 'over_complete',
        matchId,
        seq: ball.seq,
        over: events.completedOver,
        scoredPredictions,
        leaderboard,
      });
      await wsHub.broadcast(matchId, {
        type: 'leaderboard',
        matchId,
        leaderboard,
      });
    }

    // 4. Fire-and-forget async AI commentary (4 personalities, updates DB + broadcasts patch event)
    generateBallCommentary(ball)
      .then(async ({ text, styles, source }) => {
        await repo.updateBallCommentary(matchId, ball.seq, text, source);
        await wsHub.broadcast(matchId, {
          type: 'commentary',
          matchId,
          seq: ball.seq,
          commentary: text,
          commentaryStyles: styles,
          source,
        });
      })
      .catch((err) => {
        console.error('[simulator] async commentary error:', err.message);
      });

    // 4b. Broadcast lightweight insights refresh (momentum + timeline + top performers)
    repo.getRecentBalls(matchId, 60)
      .then((recentBalls) =>
        wsHub.broadcast(matchId, {
          type: 'insights',
          matchId,
          insights: buildMatchInsights(state, recentBalls),
        })
      )
      .catch(() => {});

    // 5. G2: Fire-and-forget AI innings summary with 3 highlights when innings ends
    if (events.inningsEnded) {
      const endedInnNum = events.inningsEnded.innings;
      const endedInnState = state.inningsData[endedInnNum];
      if (endedInnState) {
        generateInningsSummary(endedInnState, endedInnNum)
          .then(async ({ summary, highlights, source }) => {
            const saved = await repo.saveInningsSummary({
              id: crypto.randomUUID(),
              matchId,
              cycle: state.cycle,
              innings: endedInnNum,
              battingTeam: endedInnState.battingTeam,
              summary,
              highlights,
              source,
            });
            await wsHub.broadcast(matchId, {
              type: 'innings_summary',
              matchId,
              summary: saved,
            });
          })
          .catch((err) => {
            console.error('[simulator] innings summary error:', err.message);
          });
      }
    }

    // 6. If demo match just ended, pause briefly before looping cleanly to a new cycle
    if (matchId === 'demo' && events.matchEnded) {
      loopCooldownTicks = 3;
    }

    return { ball, state, events, scoredPredictions, scorecard };
  };

  const tick = async () => {
    if (paused || inFlight) return;
    inFlight = true;
    try {
      if (loopCooldownTicks > 0) {
        loopCooldownTicks -= 1;
        return;
      }
      await bowlOneBall('demo', null);
    } catch (err) {
      console.error('[simulator] tick error:', err.message);
    } finally {
      inFlight = false;
    }
  };

  const start = (intervalMs = config.sim.intervalMs) => {
    if (running) return;
    running = true;
    paused = false;
    // Bowl an initial ball quickly if demo match has zero balls so clients see live data immediately
    repo.getMatch('demo')
      .then((m) => {
        if (m && m.lastSeq === 0) {
          return bowlOneBall('demo', { runs: 1 });
        }
      })
      .catch(() => {});
    timer = setInterval(tick, intervalMs);
    timer.unref?.();
  };

  const stop = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    running = false;
  };

  const setPaused = (val) => {
    paused = Boolean(val);
    return { running, paused };
  };

  const getStatus = () => ({
    running,
    paused,
    intervalMs: config.sim.intervalMs,
  });

  return { start, stop, setPaused, getStatus, bowlOneBall };
}

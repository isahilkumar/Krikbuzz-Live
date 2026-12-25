import { getTeamsForMatch } from './data.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Formats legal ball count into standard cricket overs notation (e.g. 7 legal balls -> "1.1").
 */
export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completed = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${completed}.${balls}`;
}

/**
 * Calculates run rate from total runs and legal balls bowled.
 */
export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

/**
 * Calculates required run rate for a chase.
 */
export function calculateRequiredRate(runsNeeded, ballsRemaining) {
  if (runsNeeded <= 0) return 0;
  if (!ballsRemaining || ballsRemaining <= 0) return null;
  return Number(((runsNeeded * 6) / ballsRemaining).toFixed(2));
}

/**
 * Maps an over's total runs to the prediction bucket.
 */
export function getRunsBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a prediction against actual runs in the over.
 * Exact bucket match = 10 points, adjacent bucket = 3 points, otherwise 0.
 */
export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = getRunsBucket(actualRuns);
  const predIdx = BUCKETS.indexOf(predictedBucket);
  const actualIdx = BUCKETS.indexOf(actualBucket);
  if (predIdx === -1 || actualIdx === -1) {
    return { actualBucket, points: 0, outcome: 'miss' };
  }
  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return { actualBucket, points: 10, outcome: 'exact' };
  if (diff === 1) return { actualBucket, points: 3, outcome: 'close' };
  return { actualBucket, points: 0, outcome: 'miss' };
}

function createEmptyBatter(name) {
  return {
    name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissal: 'not out',
    strikeRate: 0,
  };
}

function createEmptyBowler(name) {
  return {
    name,
    legalBalls: 0,
    overs: '0.0',
    runs: 0,
    wickets: 0,
    wides: 0,
    noballs: 0,
    dots: 0,
    economy: 0,
  };
}

function createInningsState(battingTeam, bowlingTeam) {
  const striker = battingTeam.batters[0];
  const nonStriker = battingTeam.batters[1];
  const bowler = bowlingTeam.bowlers[0];
  return {
    battingTeam: battingTeam.name,
    battingShort: battingTeam.short,
    bowlingTeam: bowlingTeam.name,
    bowlingShort: bowlingTeam.short,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    wides: 0,
    noballs: 0,
    byes: 0,
    legbyes: 0,
    fours: 0,
    sixes: 0,
    striker,
    nonStriker,
    nextBatterIndex: 2,
    currentBowler: bowler,
    lastBowler: null,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
    currentOverEvents: [],
    overTotals: {}, // { [overNum]: runs }
    overStarted: {}, // { [overNum]: true }
    completedOversList: [], // [{ over: 1, runs: 8, wickets: 0, bowler: '...' }]
    fallOfWickets: [], // [{ wicket: 1, runs: 12, over: '1.3', batter: '...', dismissal: '...' }]
    batters: {
      [striker]: createEmptyBatter(striker),
      [nonStriker]: createEmptyBatter(nonStriker),
    },
    bowlers: {
      [bowler]: createEmptyBowler(bowler),
    },
    recentPartnershipRuns: 0,
    recentPartnershipBalls: 0,
    completed: false,
  };
}

/**
 * Creates a fresh match state for a match cycle.
 */
export function createInitialMatchState(matchId, oversPerInnings = 20, cycle = 1) {
  const teams = getTeamsForMatch(matchId);
  return {
    matchId,
    cycle,
    oversPerInnings,
    innings: 1,
    target: null,
    result: null,
    status: 'live',
    inningsData: {
      1: createInningsState(teams.teamA, teams.teamB),
      2: null,
    },
    lastBall: null,
    recentBalls: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Checks whether predictions for (innings, overNum) are open or locked.
 * Over numbers are 1-indexed (over 1 = legal balls 1..6).
 * As soon as the first ball of overNum is bowled (even wide/no-ball), it is locked.
 */
export function isPredictionOpen(state, innings, overNum) {
  if (!state) return { open: false, reason: 'Match state unavailable.' };
  if (state.status === 'completed') {
    return { open: false, reason: 'Match is completed.' };
  }
  const inn = Number(innings);
  const ov = Number(overNum);
  if (!Number.isInteger(inn) || inn < 1 || inn > 2) {
    return { open: false, reason: 'Innings must be 1 or 2.' };
  }
  if (!Number.isInteger(ov) || ov < 1 || ov > state.oversPerInnings) {
    return { open: false, reason: `Over must be between 1 and ${state.oversPerInnings}.` };
  }
  if (inn < state.innings) {
    return { open: false, reason: `Innings ${inn} has already ended.` };
  }
  if (inn > state.innings) {
    // Allow predicting ahead for upcoming 2nd innings over 1+
    return { open: true, reason: null };
  }

  const innState = state.inningsData[inn];
  if (!innState || innState.completed) {
    return { open: false, reason: `Innings ${inn} is complete.` };
  }

  const completedOvers = Math.floor(innState.legalBalls / 6);
  const hasStartedOver = Boolean(innState.overStarted?.[ov]) || ov <= completedOvers;

  if (hasStartedOver) {
    return {
      open: false,
      reason: `Over ${ov} of innings ${inn} has already started and predictions are locked.`,
    };
  }
  return { open: true, reason: null };
}

/**
 * Returns the next open over number for the current innings.
 */
export function getNextOpenOver(state) {
  const innState = state?.inningsData?.[state.innings];
  if (!innState || innState.completed) {
    if (state?.innings === 1) return { innings: 2, over: 1 };
    return null;
  }
  const completedOvers = Math.floor(innState.legalBalls / 6);
  const currentActiveOver = completedOvers + 1;
  const startedCurrent = Boolean(innState.overStarted?.[currentActiveOver]);
  const nextOver = startedCurrent ? currentActiveOver + 1 : currentActiveOver;
  if (nextOver > state.oversPerInnings) {
    if (state.innings === 1) return { innings: 2, over: 1 };
    return null;
  }
  return { innings: state.innings, over: nextOver };
}

function chooseNextBowler(teamBowlers, lastBowler, currentOverIdx) {
  const candidates = teamBowlers.filter((b) => b !== lastBowler);
  if (candidates.length === 0) return teamBowlers[0];
  return candidates[currentOverIdx % candidates.length];
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Applies a single delivery to the match state (pure function returning new state + ball record + events).
 *
 * delivery: {
 *   runs?: number,            // runs off the bat (or bye/legbye runs)
 *   extraType?: 'wide'|'noball'|'bye'|'legbye'|null,
 *   extraRuns?: number,       // additional extras (default 1 for wide/noball)
 *   isWicket?: boolean,
 *   dismissalType?: string,
 *   batsman?: string,
 *   bowler?: string,
 * }
 */
export function applyDelivery(prevState, seq, delivery = {}) {
  const state = deepClone(prevState);
  const teams = getTeamsForMatch(state.matchId);
  const events = {
    completedOver: null, // { innings, over, runs, wickets, bowler }
    inningsEnded: null,  // { innings, battingTeam, bowlingTeam, totalRuns, wickets, legalBalls, overs, runRate }
    matchEnded: null,    // { result }
    wicket: null,
  };

  if (state.status === 'completed') {
    throw new Error('Cannot apply delivery to a completed match.');
  }

  // Ensure innings 2 is initialized if we are in innings 2
  if (state.innings === 2 && !state.inningsData[2]) {
    state.inningsData[2] = createInningsState(teams.teamB, teams.teamA);
  }

  const inningsNum = state.innings;
  const inn = state.inningsData[inningsNum];
  const battingTeamObj = inningsNum === 1 ? teams.teamA : teams.teamB;
  const bowlingTeamObj = inningsNum === 1 ? teams.teamB : teams.teamA;

  const extraType = delivery.extraType || null;
  const isLegal = extraType !== 'wide' && extraType !== 'noball';

  let batsmanRuns = 0;
  let extras = 0;
  const rawRuns = Math.max(0, Math.min(6, Math.floor(Number(delivery.runs) || 0)));

  if (extraType === 'wide') {
    // Standard wide: 1 wide + any additional overthrow/running wides
    extras = delivery.extraRuns != null ? Math.max(1, Math.floor(Number(delivery.extraRuns))) : 1 + rawRuns;
    batsmanRuns = 0;
  } else if (extraType === 'noball') {
    // No-ball: 1 penalty + batsman runs off the bat (or extraRuns override)
    extras = delivery.extraRuns != null ? Math.max(1, Math.floor(Number(delivery.extraRuns))) : 1;
    batsmanRuns = rawRuns;
  } else if (extraType === 'bye' || extraType === 'legbye') {
    extras = Math.max(1, rawRuns || 1);
    batsmanRuns = 0;
  } else {
    batsmanRuns = rawRuns;
    extras = 0;
  }

  const totalBallRuns = batsmanRuns + extras;
  const isWicket = Boolean(delivery.isWicket) && extraType !== 'wide';
  const dismissalType = isWicket ? delivery.dismissalType || 'caught' : null;

  // Determine active over & ball-in-over (1-indexed)
  const overNum = Math.floor(inn.legalBalls / 6) + 1;
  const ballInOver = isLegal ? (inn.legalBalls % 6) + 1 : inn.legalBalls % 6;

  // Mark over as started immediately (locks predictions for this over)
  inn.overStarted[overNum] = true;

  // Allow optional admin override of batsman/bowler name
  const strikerName = delivery.batsman || inn.striker;
  const nonStrikerName = inn.nonStriker;
  const bowlerName = delivery.bowler || inn.currentBowler;

  if (!inn.batters[strikerName]) inn.batters[strikerName] = createEmptyBatter(strikerName);
  if (!inn.batters[nonStrikerName]) inn.batters[nonStrikerName] = createEmptyBatter(nonStrikerName);
  if (!inn.bowlers[bowlerName]) inn.bowlers[bowlerName] = createEmptyBowler(bowlerName);

  const batter = inn.batters[strikerName];
  const bowler = inn.bowlers[bowlerName];

  // Update team totals
  inn.totalRuns += totalBallRuns;
  inn.extras += extras;
  if (extraType === 'wide') inn.wides += extras;
  if (extraType === 'noball') inn.noballs += extras;
  if (extraType === 'bye') inn.byes += extras;
  if (extraType === 'legbye') inn.legbyes += extras;

  // Update batter stats
  if (extraType !== 'wide') {
    batter.balls += 1;
  }
  batter.runs += batsmanRuns;
  if (batsmanRuns === 4) {
    batter.fours += 1;
    inn.fours += 1;
  }
  if (batsmanRuns === 6) {
    batter.sixes += 1;
    inn.sixes += 1;
  }
  batter.strikeRate = batter.balls > 0 ? Number(((batter.runs * 100) / batter.balls).toFixed(1)) : 0;

  // Update bowler stats (byes/legbyes don't count against bowler runs)
  const bowlerChargedRuns = extraType === 'bye' || extraType === 'legbye' ? 0 : totalBallRuns;
  bowler.runs += bowlerChargedRuns;
  if (extraType === 'wide') bowler.wides += extras;
  if (extraType === 'noball') bowler.noballs += 1;
  if (isLegal) {
    inn.legalBalls += 1;
    bowler.legalBalls += 1;
    inn.currentOverLegalBalls += 1;
    if (totalBallRuns === 0 && !isWicket) bowler.dots += 1;
  }
  bowler.overs = formatOvers(bowler.legalBalls);
  bowler.economy = bowler.legalBalls > 0 ? Number(((bowler.runs * 6) / bowler.legalBalls).toFixed(2)) : 0;

  // Track partnership
  inn.recentPartnershipRuns += totalBallRuns;
  if (isLegal) inn.recentPartnershipBalls += 1;

  // Track current over totals
  inn.currentOverRuns += totalBallRuns;
  inn.overTotals[overNum] = (inn.overTotals[overNum] || 0) + totalBallRuns;

  const badge = isWicket
    ? 'W'
    : extraType === 'wide'
      ? extras > 1 ? `${extras}WD` : 'WD'
      : extraType === 'noball'
        ? batsmanRuns > 0 ? `${batsmanRuns}+NB` : 'NB'
        : extraType === 'bye'
          ? `${extras}B`
          : extraType === 'legbye'
            ? `${extras}LB`
            : String(batsmanRuns);

  inn.currentOverEvents.push(badge);

  const displayOver = isLegal
    ? `${overNum - 1}.${(inn.legalBalls % 6) === 0 ? 6 : inn.legalBalls % 6}`
    : `${overNum - 1}.${inn.legalBalls % 6}`;

  // Handle wicket
  let dismissedBatter = null;
  if (isWicket) {
    inn.wickets += 1;
    dismissedBatter = strikerName;
    batter.out = true;
    batter.dismissal =
      dismissalType === 'bowled'
        ? `b ${bowlerName}`
        : dismissalType === 'lbw'
          ? `lbw b ${bowlerName}`
          : dismissalType === 'run out'
            ? `run out`
            : dismissalType === 'stumped'
              ? `st b ${bowlerName}`
              : dismissalType === 'caught & bowled'
                ? `c & b ${bowlerName}`
                : `c & b ${bowlerName}`.replace('c & b', 'c sub b');

    if (dismissalType !== 'run out') {
      bowler.wickets += 1;
    }

    const fowEntry = {
      wicket: inn.wickets,
      runs: inn.totalRuns,
      over: displayOver,
      batter: dismissedBatter,
      dismissal: dismissalType,
    };
    inn.fallOfWickets.push(fowEntry);
    events.wicket = {
      innings: inningsNum,
      wicket: inn.wickets,
      batter: dismissedBatter,
      bowler: bowlerName,
      dismissalType,
      score: `${inn.totalRuns}/${inn.wickets}`,
      over: displayOver,
    };

    // Reset partnership
    inn.recentPartnershipRuns = 0;
    inn.recentPartnershipBalls = 0;

    // Send next batter in if not all out
    if (inn.wickets < 10 && inn.nextBatterIndex < battingTeamObj.batters.length) {
      const nextBatter = battingTeamObj.batters[inn.nextBatterIndex];
      inn.nextBatterIndex += 1;
      inn.striker = nextBatter;
      if (!inn.batters[nextBatter]) {
        inn.batters[nextBatter] = createEmptyBatter(nextBatter);
      }
    }
  } else {
    // Rotate strike on odd runs (for wide/noball rotate only if odd running runs)
    const runningRuns = extraType === 'wide' ? extras - 1 : extraType === 'noball' ? batsmanRuns : totalBallRuns;
    if (runningRuns % 2 === 1) {
      const tmp = inn.striker;
      inn.striker = inn.nonStriker;
      inn.nonStriker = tmp;
    }
  }

  const runRate = calculateRunRate(inn.totalRuns, inn.legalBalls);
  const oversStr = formatOvers(inn.legalBalls);

  // Check end of over (6 legal balls)
  const isOverComplete = isLegal && inn.legalBalls % 6 === 0;
  if (isOverComplete) {
    const completedOverWickets = inn.fallOfWickets.filter(
      (f) => Math.floor(Number(f.over)) === overNum - 1 || f.over === `${overNum - 1}.6`
    ).length;
    events.completedOver = {
      innings: inningsNum,
      over: overNum,
      runs: inn.currentOverRuns,
      wickets: completedOverWickets,
      bowler: bowlerName,
      bucket: getRunsBucket(inn.currentOverRuns),
    };
    inn.completedOversList.push({
      over: overNum,
      runs: inn.currentOverRuns,
      bowler: bowlerName,
      events: [...inn.currentOverEvents],
    });
    inn.currentOverRuns = 0;
    inn.currentOverLegalBalls = 0;
    inn.currentOverEvents = [];

    // Rotate strike at end of over
    const tmp = inn.striker;
    inn.striker = inn.nonStriker;
    inn.nonStriker = tmp;

    // Switch bowler for next over
    inn.lastBowler = bowlerName;
    const nextBowler = chooseNextBowler(bowlingTeamObj.bowlers, bowlerName, overNum);
    inn.currentBowler = nextBowler;
    if (!inn.bowlers[nextBowler]) {
      inn.bowlers[nextBowler] = createEmptyBowler(nextBowler);
    }
  }

  // Build snapshot score object for this delivery
  const maxLegalBalls = state.oversPerInnings * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - inn.legalBalls);
  const runsNeeded = state.target != null ? Math.max(0, state.target - inn.totalRuns) : null;
  const requiredRate = state.target != null ? calculateRequiredRate(runsNeeded, ballsRemaining) : null;

  const scoreSnapshot = {
    innings: inningsNum,
    battingTeam: inn.battingTeam,
    battingShort: inn.battingShort,
    bowlingTeam: inn.bowlingTeam,
    bowlingShort: inn.bowlingShort,
    totalRuns: inn.totalRuns,
    runs: inn.totalRuns,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: oversStr,
    runRate,
    target: state.target,
    runsNeeded,
    ballsRemaining,
    requiredRate,
    extras: inn.extras,
    fours: inn.fours,
    sixes: inn.sixes,
    striker: inn.striker,
    nonStriker: inn.nonStriker,
    currentBowler: inn.currentBowler,
  };

  // Check innings end / match end
  const isAllOut = inn.wickets >= 10;
  const isOversDone = inn.legalBalls >= maxLegalBalls;
  const isTargetChased = inningsNum === 2 && state.target != null && inn.totalRuns >= state.target;

  if (isAllOut || isOversDone || isTargetChased) {
    inn.completed = true;
    // If innings ended mid-over with partial over, still emit completedOver so predictions get scored
    if (!isOverComplete && inn.overTotals[overNum] != null) {
      events.completedOver = {
        innings: inningsNum,
        over: overNum,
        runs: inn.overTotals[overNum],
        wickets: isWicket ? 1 : 0,
        bowler: bowlerName,
        bucket: getRunsBucket(inn.overTotals[overNum]),
        partial: true,
      };
    }

    events.inningsEnded = {
      innings: inningsNum,
      battingTeam: inn.battingTeam,
      battingShort: inn.battingShort,
      bowlingTeam: inn.bowlingTeam,
      totalRuns: inn.totalRuns,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: oversStr,
      runRate,
    };

    if (inningsNum === 1) {
      state.target = inn.totalRuns + 1;
      state.innings = 2;
      state.inningsData[2] = createInningsState(teams.teamB, teams.teamA);
    } else {
      state.status = 'completed';
      const inn1 = state.inningsData[1];
      if (inn.totalRuns >= state.target) {
        const wktsLeft = Math.max(0, 10 - inn.wickets);
        state.result = `${inn.battingTeam} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'} (${ballsRemaining} ball${ballsRemaining === 1 ? '' : 's'} remaining)`;
      } else if (inn.totalRuns === inn1.totalRuns) {
        state.result = `Match Tied! (${inn1.totalRuns}/${inn1.wickets} vs ${inn.totalRuns}/${inn.wickets})`;
      } else {
        const margin = inn1.totalRuns - inn.totalRuns;
        state.result = `${inn1.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
      events.matchEnded = { result: state.result };
    }
  }

  const timestamp = new Date().toISOString();
  const ball = {
    type: 'ball',
    matchId: state.matchId,
    cycle: state.cycle,
    seq,
    innings: inningsNum,
    over: overNum,
    ballInOver,
    displayOver,
    legalBall: isLegal,
    runs: totalBallRuns,
    batsmanRuns,
    extras,
    extraType,
    isWicket,
    dismissalType,
    dismissedBatter,
    batsman: strikerName,
    nonStriker: nonStrikerName,
    bowler: bowlerName,
    battingTeam: inn.battingShort,
    bowlingTeam: inn.bowlingShort,
    badge,
    totalRuns: inn.totalRuns,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: oversStr,
    runRate,
    target: state.target,
    score: scoreSnapshot,
    commentary: null,
    commentarySource: null,
    timestamp,
  };

  state.lastBall = ball;
  state.recentBalls = [ball, ...(state.recentBalls || [])].slice(0, 30);
  state.updatedAt = timestamp;

  return { state, ball, events };
}

/**
 * Builds a clean public scorecard view from match state.
 */
export function buildScorecardView(state) {
  if (!state) return null;
  const activeInn = state.inningsData[state.innings] || state.inningsData[1];
  const maxLegalBalls = state.oversPerInnings * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - activeInn.legalBalls);
  const runsNeeded = state.target != null ? Math.max(0, state.target - activeInn.totalRuns) : null;
  const requiredRate = state.target != null ? calculateRequiredRate(runsNeeded, ballsRemaining) : null;

  const formatInnings = (inn, num) => {
    if (!inn) return null;
    const batters = Object.values(inn.batters).sort((a, b) => {
      if (a.name === inn.striker) return -1;
      if (b.name === inn.striker) return 1;
      if (a.name === inn.nonStriker) return -1;
      if (b.name === inn.nonStriker) return 1;
      return b.runs - a.runs;
    });
    const bowlers = Object.values(inn.bowlers).filter((b) => b.legalBalls > 0 || b.runs > 0 || b.name === inn.currentBowler);
    return {
      innings: num,
      battingTeam: inn.battingTeam,
      battingShort: inn.battingShort,
      bowlingTeam: inn.bowlingTeam,
      bowlingShort: inn.bowlingShort,
      totalRuns: inn.totalRuns,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: formatOvers(inn.legalBalls),
      runRate: calculateRunRate(inn.totalRuns, inn.legalBalls),
      extras: inn.extras,
      wides: inn.wides,
      noballs: inn.noballs,
      byes: inn.byes,
      legbyes: inn.legbyes,
      fours: inn.fours,
      sixes: inn.sixes,
      completed: inn.completed,
      fallOfWickets: inn.fallOfWickets,
      completedOversList: inn.completedOversList,
      batters: Object.values(inn.batters),
      activeBatters: batters.filter((b) => !b.out && (b.name === inn.striker || b.name === inn.nonStriker)),
      bowlers,
      striker: inn.striker,
      nonStriker: inn.nonStriker,
      currentBowler: inn.currentBowler,
      currentOverEvents: inn.currentOverEvents,
      currentOverRuns: inn.currentOverRuns,
      partnership: { runs: inn.recentPartnershipRuns, balls: inn.recentPartnershipBalls },
    };
  };

  return {
    matchId: state.matchId,
    cycle: state.cycle,
    status: state.status,
    result: state.result,
    oversPerInnings: state.oversPerInnings,
    innings: state.innings,
    target: state.target,
    runsNeeded,
    ballsRemaining,
    requiredRate,
    nextPredictionSlot: getNextOpenOver(state),
    current: {
      battingTeam: activeInn.battingTeam,
      battingShort: activeInn.battingShort,
      bowlingTeam: activeInn.bowlingTeam,
      bowlingShort: activeInn.bowlingShort,
      totalRuns: activeInn.totalRuns,
      wickets: activeInn.wickets,
      legalBalls: activeInn.legalBalls,
      overs: formatOvers(activeInn.legalBalls),
      runRate: calculateRunRate(activeInn.totalRuns, activeInn.legalBalls),
      striker: activeInn.batters[activeInn.striker] || null,
      nonStriker: activeInn.batters[activeInn.nonStriker] || null,
      bowler: activeInn.bowlers[activeInn.currentBowler] || null,
      currentOverEvents: activeInn.currentOverEvents,
      currentOverRuns: activeInn.currentOverRuns,
      partnership: { runs: activeInn.recentPartnershipRuns, balls: activeInn.recentPartnershipBalls },
    },
    innings1: formatInnings(state.inningsData[1], 1),
    innings2: formatInnings(state.inningsData[2], 2),
    lastBall: state.lastBall,
    updatedAt: state.updatedAt,
  };
}

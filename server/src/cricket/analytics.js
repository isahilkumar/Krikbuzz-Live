import { formatOvers, calculateRunRate, calculateRequiredRate } from './scoring.js';

/**
 * Transparent statistical Win Probability model using real match state:
 *   - 1st innings: compares projected score vs par (168 in T20, scaled by overs)
 *   - 2nd innings: logistic function of runs needed, balls remaining, wickets in hand, and RRR vs par RR
 * Always returns honest rule-based percentages summing to 100.
 */
export function calculateWinProbability(state) {
  if (!state) return null;
  const maxOvers = state.oversPerInnings || 20;
  const maxBalls = maxOvers * 6;
  const parScore = Math.round(maxOvers * 8.4); // 168 for 20 overs
  const inn1 = state.inningsData?.[1];
  const inn2 = state.inningsData?.[2];

  const teamA = inn1?.battingTeam || 'Team A';
  const teamAShort = inn1?.battingShort || 'T1';
  const teamB = inn1?.bowlingTeam || 'Team B';
  const teamBShort = inn1?.bowlingShort || 'T2';

  if (state.status === 'completed') {
    if (state.result?.toLowerCase().includes('tied')) {
      return { teamA, teamAShort, teamB, teamBShort, teamAPct: 50, teamBPct: 50, model: 'final-result' };
    }
    const teamBWon = inn2 && state.target != null && inn2.totalRuns >= state.target;
    return {
      teamA,
      teamAShort,
      teamB,
      teamBShort,
      teamAPct: teamBWon ? 0 : 100,
      teamBPct: teamBWon ? 100 : 0,
      model: 'final-result',
    };
  }

  // Clamp helper
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));

  if (state.innings === 1 || !inn2) {
    const runs = inn1?.totalRuns || 0;
    const wickets = inn1?.wickets || 0;
    const legalBalls = inn1?.legalBalls || 0;
    if (legalBalls === 0) {
      return { teamA, teamAShort, teamB, teamBShort, teamAPct: 50, teamBPct: 50, model: 'statistical-par', parScore };
    }
    const crr = calculateRunRate(runs, legalBalls);
    const wicketPenalty = wickets * 0.48;
    const rrDiff = crr - 8.4;
    const progress = legalBalls / maxBalls;
    const logit = rrDiff * (0.28 + progress * 0.25) - wicketPenalty * 0.55;
    const teamAPct = Math.round(Math.max(12, Math.min(88, sigmoid(logit) * 100)));
    return {
      teamA,
      teamAShort,
      teamB,
      teamBShort,
      teamAPct,
      teamBPct: 100 - teamAPct,
      projectedScore: Math.max(runs, Math.round(runs + crr * ((maxBalls - legalBalls) / 6) * Math.max(0.55, 1 - wickets * 0.05))),
      parScore,
      model: 'statistical-par',
    };
  }

  // 2nd innings chase model (teamB is chasing state.target)
  const target = state.target || parScore;
  const runs = inn2.totalRuns || 0;
  const wickets = inn2.wickets || 0;
  const legalBalls = inn2.legalBalls || 0;
  const wicketsInHand = Math.max(0, 10 - wickets);
  const runsNeeded = Math.max(0, target - runs);
  const ballsLeft = Math.max(0, maxBalls - legalBalls);

  if (runsNeeded <= 0) {
    return { teamA, teamAShort, teamB, teamBShort, teamAPct: 0, teamBPct: 100, model: 'chase-complete' };
  }
  if (ballsLeft === 0 || wicketsInHand === 0) {
    return { teamA, teamAShort, teamB, teamBShort, teamAPct: 100, teamBPct: 0, model: 'chase-complete' };
  }

  const rrr = calculateRequiredRate(runsNeeded, ballsLeft) ?? 36;
  const crr = calculateRunRate(runs, legalBalls);
  const resourceFactor = (wicketsInHand / 10) * Math.pow(ballsLeft / maxBalls, 0.35);
  const ratePressure = (8.6 - rrr) * 0.36 + (crr - 7.8) * 0.08;
  const logit = ratePressure + (resourceFactor - 0.35) * 2.2 - (runsNeeded > ballsLeft * 2.2 ? 1.4 : 0);
  const teamBPct = Math.round(Math.max(4, Math.min(96, sigmoid(logit) * 100)));

  return {
    teamA,
    teamAShort,
    teamB,
    teamBShort,
    teamAPct: 100 - teamBPct,
    teamBPct,
    runsNeeded,
    ballsLeft,
    rrr,
    model: 'statistical-chase',
  };
}

/**
 * Builds over-by-over momentum graph series (Manhattan runs + wickets + cumulative run rate).
 */
export function buildMomentumData(state) {
  if (!state) return { innings1: [], innings2: [], highestOver: null, lowestOver: null };

  const extractInnings = (inn, num) => {
    if (!inn) return [];
    const list = [];
    let cumRuns = 0;
    let cumBalls = 0;
    const completed = inn.completedOversList || [];
    for (const o of completed) {
      cumRuns += o.runs;
      cumBalls += 6;
      const wkts = (inn.fallOfWickets || []).filter((f) => {
        const [ovStr, ballStr] = String(f.over).split('.');
        const fOver = ballStr === '6' ? Number(ovStr) + 1 : Number(ovStr) + 1;
        return fOver === o.over || (Math.floor(Number(f.over)) === o.over - 1 && ballStr !== '0');
      }).length;
      list.push({
        innings: num,
        over: o.over,
        label: `${o.over}`,
        runs: o.runs,
        wickets: wkts,
        bowler: o.bowler,
        cumRuns,
        runRate: calculateRunRate(cumRuns, cumBalls),
        inProgress: false,
      });
    }

    // Include current in-progress over if any ball has been bowled
    if (!inn.completed && inn.currentOverEvents && inn.currentOverEvents.length > 0) {
      const ovNum = Math.floor(inn.legalBalls / 6) + 1;
      const totalCum = cumRuns + (inn.currentOverRuns || 0);
      const totalBalls = cumBalls + (inn.currentOverLegalBalls || 0);
      const wkts = inn.currentOverEvents.filter((e) => e === 'W').length;
      list.push({
        innings: num,
        over: ovNum,
        label: `${ovNum}*`,
        runs: inn.currentOverRuns || 0,
        wickets: wkts,
        bowler: inn.currentBowler,
        cumRuns: totalCum,
        runRate: totalBalls > 0 ? calculateRunRate(totalCum, totalBalls) : 0,
        inProgress: true,
      });
    }
    return list;
  };

  const i1 = extractInnings(state.inningsData?.[1], 1);
  const i2 = extractInnings(state.inningsData?.[2], 2);
  const completedAll = [...i1, ...i2].filter((x) => !x.inProgress);

  const highestOver = completedAll.length
    ? [...completedAll].sort((a, b) => b.runs - a.runs)[0]
    : null;
  const lowestOver = completedAll.length
    ? [...completedAll].sort((a, b) => a.runs - b.runs)[0]
    : null;

  return { innings1: i1, innings2: i2, highestOver, lowestOver };
}

/**
 * Builds visual timeline of key moments (4s, 6s, Wickets, 50s, 100s, Innings Breaks).
 */
export function buildMatchTimeline(state, balls = []) {
  const events = [];
  const seenMilestones = new Set();

  // Process recent/available balls chronologically
  const ordered = [...balls].sort((a, b) => a.seq - b.seq);
  for (const b of ordered) {
    if (b.isWicket) {
      events.push({
        id: `w-${b.seq}`,
        seq: b.seq,
        innings: b.innings,
        over: b.displayOver,
        kind: 'wicket',
        title: `WICKET • ${b.dismissedBatter || b.batsman}`,
        detail: `${b.bowler} (${b.dismissalType}) • Score ${b.totalRuns}/${b.wickets}`,
      });
    } else if (b.batsmanRuns === 6) {
      events.push({
        id: `6-${b.seq}`,
        seq: b.seq,
        innings: b.innings,
        over: b.displayOver,
        kind: 'six',
        title: `SIX • ${b.batsman}`,
        detail: `Launched off ${b.bowler} • Score ${b.totalRuns}/${b.wickets}`,
      });
    } else if (b.batsmanRuns === 4) {
      events.push({
        id: `4-${b.seq}`,
        seq: b.seq,
        innings: b.innings,
        over: b.displayOver,
        kind: 'four',
        title: `FOUR • ${b.batsman}`,
        detail: `Boundary off ${b.bowler} • Score ${b.totalRuns}/${b.wickets}`,
      });
    }

    // Team milestones (50, 100, 150, 200)
    const milestone = Math.floor(b.totalRuns / 50) * 50;
    if (milestone >= 50) {
      const key = `team-${b.innings}-${milestone}`;
      if (!seenMilestones.has(key)) {
        seenMilestones.add(key);
        events.push({
          id: key,
          seq: b.seq,
          innings: b.innings,
          over: b.displayOver,
          kind: 'milestone',
          title: `${b.battingTeam} reaches ${milestone}`,
          detail: `${b.totalRuns}/${b.wickets} at ${b.displayOver} ov`,
        });
      }
    }
  }

  // Batter 50 / 100 milestones from state
  for (const innNum of [1, 2]) {
    const inn = state?.inningsData?.[innNum];
    if (!inn) continue;
    for (const batter of Object.values(inn.batters || {})) {
      if (batter.runs >= 100) {
        events.push({
          id: `bat100-${innNum}-${batter.name}`,
          seq: 999999,
          innings: innNum,
          over: formatOvers(inn.legalBalls),
          kind: 'milestone',
          title: `CENTURY • ${batter.name}`,
          detail: `${batter.runs} (${batter.balls}b, ${batter.fours}×4, ${batter.sixes}×6)`,
        });
      } else if (batter.runs >= 50) {
        events.push({
          id: `bat50-${innNum}-${batter.name}`,
          seq: 999998,
          innings: innNum,
          over: formatOvers(inn.legalBalls),
          kind: 'milestone',
          title: `FIFTY • ${batter.name}`,
          detail: `${batter.runs} (${batter.balls}b, ${batter.fours}×4, ${batter.sixes}×6)`,
        });
      }
    }
  }

  return events.slice(-24).reverse();
}

/**
 * Aggregates top performers and detailed player profiles from the current match.
 */
export function buildPlayersSummary(state) {
  const map = new Map();
  const ensure = (name, team) => {
    if (!map.has(name)) {
      map.set(name, {
        name,
        team,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: null,
        wickets: 0,
        bowledBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        economy: 0,
        dots: 0,
      });
    }
    return map.get(name);
  };

  for (const innNum of [1, 2]) {
    const inn = state?.inningsData?.[innNum];
    if (!inn) continue;
    for (const b of Object.values(inn.batters || {})) {
      const p = ensure(b.name, inn.battingShort);
      p.runs += b.runs;
      p.balls += b.balls;
      p.fours += b.fours;
      p.sixes += b.sixes;
      p.dismissal = b.dismissal;
      p.strikeRate = p.balls > 0 ? Number(((p.runs * 100) / p.balls).toFixed(1)) : 0;
    }
    for (const bw of Object.values(inn.bowlers || {})) {
      const p = ensure(bw.name, inn.bowlingShort);
      p.wickets += bw.wickets;
      p.bowledBalls += bw.legalBalls;
      p.runsConceded += bw.runs;
      p.dots += bw.dots;
      p.overs = formatOvers(p.bowledBalls);
      p.economy = p.bowledBalls > 0 ? Number(((p.runsConceded * 6) / p.bowledBalls).toFixed(2)) : 0;
    }
  }

  const all = Array.from(map.values());
  const topBatters = [...all].filter((p) => p.balls > 0 || p.runs > 0).sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate).slice(0, 5);
  const topBowlers = [...all].filter((p) => p.bowledBalls > 0 || p.wickets > 0).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy).slice(0, 5);

  return { players: all, topBatters, topBowlers };
}

export function buildMatchInsights(state, balls = []) {
  return {
    winProbability: calculateWinProbability(state),
    momentum: buildMomentumData(state),
    timeline: buildMatchTimeline(state, balls),
    ...buildPlayersSummary(state),
  };
}

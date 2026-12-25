import { buildScorecardView } from '../cricket/scoring.js';
import { calculateWinProbability } from '../cricket/analytics.js';
import { generateText, isLlmConfigured } from './llmClient.js';

const UNANSWERABLE_PATTERNS = [
  /\b(weather|rain|temperature|humidity|forecast|wind|pitch\s+report|dew\s+factor)\b/i,
  /\b(salary|net\s+worth|income|contract|wife|girlfriend|married|age|birthday|height|instagram|twitter|religion|politics)\b/i,
  /\b(next\s+match|tomorrow|yesterday|schedule|world\s+cup\s+winner|who\s+will\s+win|predict|betting|odds|fixed|umpire\s+name|referee|crowd\s+size|attendance|ticket\s+price|tv\s+channel|streaming)\b/i,
  /\b(stock|crypto|bitcoin|recipe|capital\s+of|president|prime\s+minister|write\s+code|python|javascript|homework|joke|poem)\b/i,
];

/**
 * Extracts strictly verified match facts from stored match state & balls.
 */
function buildMatchFacts(match, balls = []) {
  const scorecard = buildScorecardView(match?.state);
  if (!scorecard) return null;

  const allBatters = [
    ...(scorecard.innings1?.batters || []).map((b) => ({ ...b, innings: 1, team: scorecard.innings1.battingShort })),
    ...(scorecard.innings2?.batters || []).map((b) => ({ ...b, innings: 2, team: scorecard.innings2.battingShort })),
  ];
  const allBowlers = [
    ...(scorecard.innings1?.bowlers || []).map((b) => ({ ...b, innings: 1, team: scorecard.innings1.bowlingShort })),
    ...(scorecard.innings2?.bowlers || []).map((b) => ({ ...b, innings: 2, team: scorecard.innings2.bowlingShort })),
  ];

  const topScorers = [...allBatters]
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 5);

  const topBowlers = [...allBowlers]
    .filter((b) => b.legalBalls > 0 || b.wickets > 0 || b.runs > 0)
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy || a.runs - b.runs)
    .slice(0, 5);

  const totalFours =
    (scorecard.innings1?.fours || 0) + (scorecard.innings2?.fours || 0);
  const totalSixes =
    (scorecard.innings1?.sixes || 0) + (scorecard.innings2?.sixes || 0);
  const totalExtras =
    (scorecard.innings1?.extras || 0) + (scorecard.innings2?.extras || 0);
  const winProb = calculateWinProbability(match?.state);

  return {
    matchTitle: match.title,
    venue: match.venue,
    status: scorecard.status,
    result: scorecard.result,
    innings: scorecard.innings,
    target: scorecard.target,
    runsNeeded: scorecard.runsNeeded,
    ballsRemaining: scorecard.ballsRemaining,
    requiredRate: scorecard.requiredRate,
    winProbability: winProb,
    current: {
      battingTeam: scorecard.current.battingTeam,
      battingShort: scorecard.current.battingShort,
      bowlingTeam: scorecard.current.bowlingTeam,
      score: `${scorecard.current.totalRuns}/${scorecard.current.wickets}`,
      totalRuns: scorecard.current.totalRuns,
      wickets: scorecard.current.wickets,
      overs: scorecard.current.overs,
      legalBalls: scorecard.current.legalBalls,
      runRate: scorecard.current.runRate,
      striker: scorecard.current.striker,
      nonStriker: scorecard.current.nonStriker,
      bowler: scorecard.current.bowler,
      currentOverEvents: scorecard.current.currentOverEvents,
      currentOverRuns: scorecard.current.currentOverRuns,
      partnership: scorecard.current.partnership,
    },
    innings1: scorecard.innings1
      ? {
          team: scorecard.innings1.battingTeam,
          short: scorecard.innings1.battingShort,
          score: `${scorecard.innings1.totalRuns}/${scorecard.innings1.wickets}`,
          totalRuns: scorecard.innings1.totalRuns,
          wickets: scorecard.innings1.wickets,
          overs: scorecard.innings1.overs,
          runRate: scorecard.innings1.runRate,
          fours: scorecard.innings1.fours,
          sixes: scorecard.innings1.sixes,
          extras: scorecard.innings1.extras,
          fallOfWickets: scorecard.innings1.fallOfWickets,
          completedOvers: scorecard.innings1.completedOversList,
        }
      : null,
    innings2: scorecard.innings2
      ? {
          team: scorecard.innings2.battingTeam,
          short: scorecard.innings2.battingShort,
          score: `${scorecard.innings2.totalRuns}/${scorecard.innings2.wickets}`,
          totalRuns: scorecard.innings2.totalRuns,
          wickets: scorecard.innings2.wickets,
          overs: scorecard.innings2.overs,
          runRate: scorecard.innings2.runRate,
          fours: scorecard.innings2.fours,
          sixes: scorecard.innings2.sixes,
          extras: scorecard.innings2.extras,
          fallOfWickets: scorecard.innings2.fallOfWickets,
          completedOvers: scorecard.innings2.completedOversList,
        }
      : null,
    topScorers,
    topBowlers,
    allBatters,
    allBowlers,
    totalFours,
    totalSixes,
    totalExtras,
    lastBall: scorecard.lastBall,
    recentBalls: balls.slice(-6).map((b) => ({
      seq: b.seq,
      over: b.displayOver,
      batsman: b.batsman,
      bowler: b.bowler,
      badge: b.badge,
      runs: b.runs,
      isWicket: b.isWicket,
    })),
  };
}

function answerDeterministically(question, facts) {
  const q = question.toLowerCase();

  // Check if no balls bowled yet
  if (facts.current.legalBalls === 0 && facts.current.totalRuns === 0 && !facts.innings2) {
    if (/(score|top\s+scorer|highest|wicket|bowler|run\s+rate|six|four|boundar|last\s+ball|over)/i.test(q)) {
      return `No deliveries have been bowled yet in ${facts.matchTitle}. The current score is 0/0 after 0.0 overs.`;
    }
  }

  // Specific player lookup (checks if a player's name or surname is mentioned)
  const matchedBatter = facts.allBatters.find((b) => {
    const parts = b.name.toLowerCase().split(' ');
    return q.includes(b.name.toLowerCase()) || parts.some((p) => p.length >= 4 && q.includes(p));
  });
  const matchedBowler = facts.allBowlers.find((b) => {
    const parts = b.name.toLowerCase().split(' ');
    return q.includes(b.name.toLowerCase()) || parts.some((p) => p.length >= 4 && q.includes(p));
  });

  if ((matchedBatter || matchedBowler) && !/(top\s+scorer|highest\s+scorer|most\s+runs|best\s+bowler|most\s+wickets|top\s+performer|best\s+player)/i.test(q)) {
    const lines = [];
    if (matchedBatter) {
      lines.push(
        `${matchedBatter.name} (${matchedBatter.team}): ${matchedBatter.runs} run${matchedBatter.runs === 1 ? '' : 's'} off ${matchedBatter.balls} ball${matchedBatter.balls === 1 ? '' : 's'} (${matchedBatter.fours} four${matchedBatter.fours === 1 ? '' : 's'}, ${matchedBatter.sixes} six${matchedBatter.sixes === 1 ? '' : 'es'}, SR ${matchedBatter.strikeRate}) — ${matchedBatter.dismissal}.`
      );
    }
    if (matchedBowler && matchedBowler.legalBalls + matchedBowler.runs > 0) {
      lines.push(
        `Bowling: ${matchedBowler.wickets}/${matchedBowler.runs} in ${matchedBowler.overs} overs (econ ${matchedBowler.economy}, ${matchedBowler.dots} dots).`
      );
    }
    if (lines.length > 0) return lines.join(' ');
  }

  // Top performer / player of the match
  if (/(top\s+performer|best\s+player|mvp|player\s+of\s+the\s+match|man\s+of\s+the\s+match|star\s+player)/i.test(q)) {
    const topBat = facts.topScorers[0];
    const topBowl = facts.topBowlers[0];
    if (!topBat && !topBowl) return 'No player stats are recorded yet in this match.';
    const parts = [];
    if (topBat) parts.push(`Top batter: ${topBat.name} (${topBat.team}) with ${topBat.runs} off ${topBat.balls} balls (SR ${topBat.strikeRate})`);
    if (topBowl) parts.push(`Top bowler: ${topBowl.name} (${topBowl.team}) with ${topBowl.wickets}/${topBowl.runs} in ${topBowl.overs} overs (econ ${topBowl.economy})`);
    return `${parts.join('. ')}.`;
  }

  // Win probability (transparent statistical model)
  if (/(win(?:ning)?\s+probab|win(?:ning)?\s+chance|win(?:ning)?\s+percent|who\s+is\s+winning|who\s+has\s+the\s+edge|who'?s\s+ahead)/i.test(q)) {
    const wp = facts.winProbability;
    if (!wp) return 'Win probability is not available yet.';
    const leader = wp.teamAPct === wp.teamBPct ? 'It is dead even right now' : wp.teamAPct > wp.teamBPct ? `${wp.teamA} hold the edge` : `${wp.teamB} hold the edge`;
    return `${leader}: ${wp.teamA} ${wp.teamAPct}% vs ${wp.teamB} ${wp.teamBPct}% (statistical model based on score, wickets in hand, overs remaining, and run rate).${wp.projectedScore ? ` Projected 1st-innings total: ${wp.projectedScore} (par ${wp.parScore}).` : ''}`;
  }

  // Team comparison
  if (/(compar|head\s+to\s+head|versus|vs\b)/i.test(q)) {
    const i1 = facts.innings1;
    const i2 = facts.innings2;
    const wp = facts.winProbability;
    if (!i2) {
      return `Only the 1st innings is underway: ${i1.short} are ${i1.score} (${i1.overs} ov, RR ${i1.runRate}, ${i1.fours} fours, ${i1.sixes} sixes). ${facts.current.bowlingTeam} are yet to bat. Statistical win odds: ${wp?.teamAShort} ${wp?.teamAPct}% – ${wp?.teamBShort} ${wp?.teamBPct}%.`;
    }
    return `Team comparison: ${i1.short} posted ${i1.score} (${i1.overs} ov, RR ${i1.runRate}, ${i1.fours} fours, ${i1.sixes} sixes, ${i1.extras} extras). ${i2.short} are ${i2.score} (${i2.overs} ov, RR ${i2.runRate}, ${i2.fours} fours, ${i2.sixes} sixes, ${i2.extras} extras). Win probability: ${wp?.teamAShort} ${wp?.teamAPct}% – ${wp?.teamBShort} ${wp?.teamBPct}%.`;
  }

  // Match analysis
  if (/(analyz|analyse|breakdown|insight)/i.test(q)) {
    const wp = facts.winProbability;
    const topBat = facts.topScorers[0];
    const topBowl = facts.topBowlers[0];
    const chaseBit = facts.target != null
      ? ` Chasing ${facts.target}, ${facts.current.battingShort} need ${facts.runsNeeded} off ${facts.ballsRemaining} balls (RRR ${facts.requiredRate ?? 'N/A'}).`
      : '';
    return `Match analysis: ${facts.current.battingTeam} are ${facts.current.score} in ${facts.current.overs} overs (CRR ${facts.current.runRate}).${chaseBit} Key impact: ${topBat ? `${topBat.name} (${topBat.runs} off ${topBat.balls})` : 'N/A'} with the bat and ${topBowl ? `${topBowl.name} (${topBowl.wickets}/${topBowl.runs})` : 'N/A'} with the ball. Win odds: ${wp?.teamAShort} ${wp?.teamAPct}% – ${wp?.teamBShort} ${wp?.teamBPct}%.`;
  }

  // Current match situation
  if (/(situation|state\s+of\s+the\s+game|where\s+does\s+the\s+match)/i.test(q)) {
    const s = facts.current.striker;
    const bw = facts.current.bowler;
    const chaseBit = facts.target != null
      ? ` ${facts.current.battingShort} need ${facts.runsNeeded} runs from ${facts.ballsRemaining} balls (target ${facts.target}, RRR ${facts.requiredRate ?? 'N/A'}).`
      : ` 1st innings in progress with ${Math.max(0, 10 - facts.current.wickets)} wickets in hand.`;
    return `Current situation: ${facts.current.battingTeam} are ${facts.current.score} (${facts.current.overs} ov, CRR ${facts.current.runRate}).${chaseBit}${s && bw ? ` ${s.name} (${s.runs}* off ${s.balls}) is facing ${bw.name} (${bw.wickets}/${bw.runs}).` : ''}`;
  }

  // Top scorer / most runs
  if (/(top\s+scorer|highest\s+scorer|most\s+runs|leading\s+run|who\s+scored\s+the\s+most|who\s+is\s+leading\s+with\s+the\s+bat)/i.test(q)) {
    const top = facts.topScorers[0];
    if (!top) return 'No batting data is recorded yet in this match.';
    const runnerUp = facts.topScorers[1];
    return runnerUp && runnerUp.runs > 0
      ? `The top scorer is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}). Next is ${runnerUp.name} (${runnerUp.team}) with ${runnerUp.runs} off ${runnerUp.balls}.`
      : `The top scorer is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
  }

  // Best bowler / most wickets
  if (/(best\s+bowler|top\s+bowler|most\s+wickets|leading\s+wicket|who\s+took\s+the\s+most)/i.test(q)) {
    const best = facts.topBowlers[0];
    if (!best) return 'No bowling data is recorded yet in this match.';
    return `The leading bowler is ${best.name} (${best.team}) with ${best.wickets}/${best.runs} in ${best.overs} overs (economy ${best.economy}).`;
  }

  // Current batters / crease / striker
  if (/(who\s+is\s+batting|at\s+the\s+crease|current\s+batter|on\s+strike|striker|partnership)/i.test(q)) {
    const s = facts.current.striker;
    const ns = facts.current.nonStriker;
    const p = facts.current.partnership;
    return `Currently batting for ${facts.current.battingTeam}: ${s?.name || 'N/A'} (${s?.runs ?? 0}* off ${s?.balls ?? 0}) on strike and ${ns?.name || 'N/A'} (${ns?.runs ?? 0}* off ${ns?.balls ?? 0}) at the non-striker's end. Current partnership: ${p.runs} runs off ${p.balls} balls.`;
  }

  // Current bowler
  if (/(who\s+is\s+bowling|current\s+bowler)/i.test(q)) {
    const bw = facts.current.bowler;
    if (!bw) return 'No active bowler data recorded yet.';
    return `${bw.name} is bowling right now with figures of ${bw.wickets}/${bw.runs} in ${bw.overs} overs (economy ${bw.economy}).`;
  }

  // Target / chase / required rate
  if (/(target|need\s+to\s+win|runs\s+needed|required\s+rate|rrr|chase)/i.test(q)) {
    if (facts.target == null) {
      return `This is still the 1st innings (${facts.current.battingTeam} ${facts.current.score} in ${facts.current.overs} overs), so no chase target is set yet.`;
    }
    return `${facts.current.battingTeam} need ${facts.runsNeeded} runs from ${facts.ballsRemaining} balls to chase ${facts.target} (required rate: ${facts.requiredRate ?? 'N/A'}).`;
  }

  // Run rate / economy
  if (/(run\s+rate|crr|scoring\s+rate)/i.test(q)) {
    return `${facts.current.battingTeam}'s current run rate is ${facts.current.runRate} (${facts.current.score} in ${facts.current.overs} overs).`;
  }

  // Boundaries: sixes / fours
  if (/(six|sixes|6s)/i.test(q) && !/(four|4s)/i.test(q)) {
    return `There have been ${facts.totalSixes} six${facts.totalSixes === 1 ? '' : 'es'} in the match so far (${facts.innings1?.sixes || 0} in 1st innings${facts.innings2 ? `, ${facts.innings2.sixes} in 2nd innings` : ''}).`;
  }
  if (/(four|fours|4s)/i.test(q) && !/(six|6s)/i.test(q)) {
    return `There have been ${facts.totalFours} four${facts.totalFours === 1 ? '' : 's'} in the match so far (${facts.innings1?.fours || 0} in 1st innings${facts.innings2 ? `, ${facts.innings2.fours} in 2nd innings` : ''}).`;
  }
  if (/(boundar)/i.test(q)) {
    return `Match boundaries so far: ${facts.totalFours} fours and ${facts.totalSixes} sixes (${facts.totalFours + facts.totalSixes} total boundaries).`;
  }

  // Extras
  if (/(extra|wide|no\s*ball|bye)/i.test(q)) {
    const curInn = facts.innings === 2 ? facts.innings2 : facts.innings1;
    return `Total extras in the match: ${facts.totalExtras}. Current innings (${curInn?.short || facts.current.battingShort}): ${curInn?.extras || 0} extras.`;
  }

  // Wickets / fall of wickets
  if (/(fall\s+of\s+wicket|fow|who\s+got\s+out|how\s+many\s+wickets|wickets?\s+fallen)/i.test(q)) {
    const curInn = facts.innings === 2 ? facts.innings2 : facts.innings1;
    const fow = curInn?.fallOfWickets || [];
    if (fow.length === 0) {
      return `No wickets have fallen in the current innings (${facts.current.battingTeam} ${facts.current.score} in ${facts.current.overs} overs).`;
    }
    const list = fow.slice(-5).map((f) => `${f.batter} (${f.dismissal}) at ${f.runs}/${f.wicket} (${f.over})`).join(', ');
    return `${facts.current.wickets} wicket${facts.current.wickets === 1 ? '' : 's'} fallen in the current innings: ${list}.`;
  }

  // Last ball / recent balls
  if (/(last\s+ball|previous\s+ball|recent\s+ball|this\s+over)/i.test(q)) {
    const lb = facts.lastBall;
    if (!lb) return 'No deliveries have been bowled yet.';
    const recent = facts.recentBalls.map((b) => `${b.over}: ${b.badge}`).join(' | ');
    return `Last ball (${lb.displayOver}): ${lb.bowler} to ${lb.batsman} — ${lb.badge}${lb.isWicket ? ` (${lb.dismissalType})` : ''}. Recent: ${recent}.`;
  }

  // Current score / summary / overs
  if (/(score|status|summary|what\s+is\s+happening|update|overs|match\s+state)/i.test(q)) {
    const base = `${facts.current.battingTeam} are ${facts.current.score} in ${facts.current.overs} overs (CRR ${facts.current.runRate}).`;
    const targetBit =
      facts.target != null
        ? ` Chasing ${facts.target}, need ${facts.runsNeeded} off ${facts.ballsRemaining} balls (RRR ${facts.requiredRate ?? 'N/A'}).`
        : '';
    const resultBit = facts.result ? ` Result: ${facts.result}.` : '';
    return `${base}${targetBit}${resultBit}`;
  }

  // Otherwise refuse because data can't reliably answer it
  return `I can only answer questions backed by stored match data (score, run rate, top scorer, best bowler, current batters, wickets, boundaries, extras, target, or recent balls). I cannot answer "${question.trim()}" from the recorded match data.`;
}

function collectAllowedNumbers(obj, set = new Set()) {
  if (obj == null) return set;
  if (typeof obj === 'number' && Number.isFinite(obj)) {
    set.add(String(obj));
    set.add(String(Math.round(obj)));
    if (!Number.isInteger(obj)) {
      set.add(obj.toFixed(1));
      set.add(obj.toFixed(2));
    }
    return set;
  }
  if (typeof obj === 'string') {
    const nums = obj.match(/\d+(?:\.\d+)?/g);
    if (nums) nums.forEach((n) => set.add(n));
    return set;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectAllowedNumbers(item, set);
    return set;
  }
  if (typeof obj === 'object') {
    for (const value of Object.values(obj)) collectAllowedNumbers(value, set);
  }
  return set;
}

/**
 * Answers a fan's question strictly from stored match data.
 * Never invents numbers and refuses questions outside recorded match data.
 */
export async function answerMatchQuestion(question, match, balls = []) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) {
    return {
      answer: 'Please ask a question about the live match.',
      grounded: true,
      refused: true,
      source: 'validation',
    };
  }

  if (UNANSWERABLE_PATTERNS.some((p) => p.test(cleanQ))) {
    return {
      answer:
        "I don't have that information in the stored match data. I can only answer questions about recorded match stats like the score, top scorer, best bowler, run rate, wickets, boundaries, target, and recent balls.",
      grounded: true,
      refused: true,
      source: 'guardrail',
    };
  }

  const facts = buildMatchFacts(match, balls);
  if (!facts) {
    return {
      answer: 'Match data is not available right now.',
      grounded: true,
      refused: true,
      source: 'guardrail',
    };
  }

  const detAnswer = answerDeterministically(cleanQ, facts);
  const detRefused = detAnswer.startsWith('I can only answer questions backed by stored match data');

  if (!isLlmConfigured()) {
    return {
      answer: detAnswer,
      grounded: true,
      refused: detRefused,
      source: 'grounded',
    };
  }

  const compactFacts = {
    matchTitle: facts.matchTitle,
    status: facts.status,
    result: facts.result,
    innings: facts.innings,
    target: facts.target,
    runsNeeded: facts.runsNeeded,
    ballsRemaining: facts.ballsRemaining,
    requiredRate: facts.requiredRate,
    current: facts.current,
    topScorers: facts.topScorers,
    topBowlers: facts.topBowlers,
    totalFours: facts.totalFours,
    totalSixes: facts.totalSixes,
    totalExtras: facts.totalExtras,
    innings1: facts.innings1,
    innings2: facts.innings2,
    recentBalls: facts.recentBalls,
  };

  const llmAnswer = await generateText({
    systemPrompt:
      'You are Krikbuzz Match Analyst. Answer the user question using ONLY the JSON match data provided. NEVER invent, estimate, or round numbers differently from the JSON. If the question cannot be answered strictly from the JSON data, politely refuse and state what stored match data you can answer. Keep answers to 1-3 crisp sentences.',
    userPrompt: `Match data JSON:\n${JSON.stringify(compactFacts)}\n\nQuestion: ${cleanQ}`,
    temperature: 0.1,
    maxTokens: 180,
  });

  if (!llmAnswer) {
    return { answer: detAnswer, grounded: true, refused: detRefused, source: 'grounded' };
  }

  // Numeric hallucination guardrail: verify every number in LLM answer exists in stored facts (allow 1, 2, 3, 4, 6 as common cricket labels)
  const allowedNumbers = collectAllowedNumbers(compactFacts, new Set(['1', '2', '3', '4', '6']));
  const answerNumbers = llmAnswer.match(/\d+(?:\.\d+)?/g) || [];
  const hasInventedNumber = answerNumbers.some((n) => !allowedNumbers.has(n));

  if (hasInventedNumber) {
    return { answer: detAnswer, grounded: true, refused: detRefused, source: 'grounded-guardrail' };
  }

  const refused = /\b(cannot answer|don't have|do not have|not available in|not in the stored|unable to answer)\b/i.test(
    llmAnswer
  );
  return { answer: llmAnswer, grounded: true, refused, source: 'llm' };
}

import { generateText, isLlmConfigured } from './llmClient.js';

/**
 * G2: Generates an end-of-innings summary with exactly 3 grounded highlights.
 */
export async function generateInningsSummary(inningsState, inningsNum) {
  const batters = Object.values(inningsState.batters || {}).sort((a, b) => b.runs - a.runs);
  const bowlers = Object.values(inningsState.bowlers || {})
    .filter((b) => b.legalBalls > 0 || b.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
  const oversList = inningsState.completedOversList || [];
  const biggestOver = [...oversList].sort((a, b) => b.runs - a.runs)[0];

  const topBatter = batters[0];
  const topBowler = bowlers[0];

  const highlights = [
    topBatter
      ? `Top knock: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours}×4, ${topBatter.sixes}×6, SR ${topBatter.strikeRate}).`
      : `Team total: ${inningsState.totalRuns}/${inningsState.wickets} with ${inningsState.fours} fours and ${inningsState.sixes} sixes.`,
    topBowler
      ? `Bowling standout: ${topBowler.name} returned ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (econ ${topBowler.economy}).`
      : `Discipline check: ${inningsState.extras} extras conceded in the innings.`,
    biggestOver
      ? `Momentum over: Over ${biggestOver.over} produced ${biggestOver.runs} runs (${biggestOver.bowler} bowling).`
      : `Boundary tally: ${inningsState.fours} fours and ${inningsState.sixes} sixes across the innings.`,
  ];

  const summary = `${inningsState.battingTeam} finished innings ${inningsNum} on ${inningsState.totalRuns}/${inningsState.wickets} in ${inningsState.overs || `${Math.floor(inningsState.legalBalls / 6)}.${inningsState.legalBalls % 6}`} overs (RR ${inningsState.legalBalls > 0 ? ((inningsState.totalRuns * 6) / inningsState.legalBalls).toFixed(2) : '0.00'}).`;

  if (!isLlmConfigured()) {
    return { summary, highlights, source: 'grounded' };
  }

  const fact = {
    innings: inningsNum,
    battingTeam: inningsState.battingTeam,
    score: `${inningsState.totalRuns}/${inningsState.wickets}`,
    fours: inningsState.fours,
    sixes: inningsState.sixes,
    extras: inningsState.extras,
    topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
    topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runs } : null,
    biggestOver: biggestOver ? { over: biggestOver.over, runs: biggestOver.runs } : null,
  };

  const llmText = await generateText({
    systemPrompt:
      'Summarize the completed cricket innings using ONLY the provided JSON. Respond strictly with JSON: {"summary": "1 sentence", "highlights": ["highlight 1", "highlight 2", "highlight 3"]}. Never invent any number or player.',
    userPrompt: JSON.stringify(fact),
    temperature: 0.3,
    maxTokens: 200,
  });

  if (!llmText) return { summary, highlights, source: 'grounded' };

  try {
    const match = llmText.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length === 3) {
        return {
          summary: String(parsed.summary),
          highlights: parsed.highlights.map((h) => String(h)),
          source: 'llm',
        };
      }
    }
  } catch {
    // fallback
  }

  return { summary, highlights, source: 'grounded' };
}

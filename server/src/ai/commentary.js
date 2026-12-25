import { generateText, isLlmConfigured } from './llmClient.js';

function pick(list, seed) {
  return list[Math.abs(seed) % list.length];
}

/**
 * Generates grounded one-line commentary in 4 selectable personalities:
 *   - pro:     Classic broadcast commentator (default)
 *   - funny:   Lighthearted witty commentary
 *   - fan:     Passionate Indian stadium fan energy
 *   - analyst: Crisp tactical / statistical insight
 */
export function buildCommentaryStyles(ball) {
  const { seq, batsman, bowler, runs, batsmanRuns, extras, extraType, isWicket, dismissalType, displayOver, totalRuns, wickets, runRate } = ball;
  const scoreTag = `${totalRuns}/${wickets}`;

  if (isWicket) {
    return {
      pro: pick(
        [
          `WICKET! ${bowler} strikes — ${batsman} is out (${dismissalType}) at ${displayOver}! Score: ${scoreTag}.`,
          `OUT! Crucial breakthrough by ${bowler}! ${batsman} departs (${dismissalType}) on ${scoreTag}.`,
          `GONE! ${batsman} walks back (${dismissalType}), ${bowler} celebrates at ${displayOver}. ${scoreTag}.`,
        ],
        seq
      ),
      funny: `Oh dear! ${batsman} donated a souvenir wicket (${dismissalType}) to ${bowler} at ${displayOver}. Back to the AC dressing room! ${scoreTag}.`,
      fan: `OHH YESSS! WHAT A WICKET by ${bowler}! ${batsman} gone (${dismissalType})! Stadium is ERUPTING! ${scoreTag}!`,
      analyst: `Breakthrough at ${displayOver}: ${bowler} removes ${batsman} (${dismissalType}). Total stands at ${scoreTag} (RR ${runRate}).`,
    };
  }

  if (extraType === 'wide') {
    return {
      pro: `Wide ball from ${bowler}, ${extras} extra${extras === 1 ? '' : 's'} added to move the total to ${scoreTag}.`,
      funny: `${bowler} tried to bowl to a postcode outside the pitch! ${extras} free wide run${extras === 1 ? '' : 's'} gifted. ${scoreTag}.`,
      fan: `Freebie! Wide from ${bowler}, ${extras} bonus run${extras === 1 ? '' : 's'}! We'll take every single one! ${scoreTag}.`,
      analyst: `Ill-directed delivery: wide concedes ${extras} extra without reducing balls remaining. ${scoreTag} (RR ${runRate}).`,
    };
  }

  if (extraType === 'noball') {
    return {
      pro: batsmanRuns > 0
        ? `No-ball by ${bowler}! ${batsman} picks up ${batsmanRuns} off the bat (${runs} total), free hit coming — ${scoreTag}.`
        : `No-ball from ${bowler}! ${extras} extra added and a free hit is on the way. ${scoreTag}.`,
      funny: `${bowler} forgot where the crease line lives! No-ball + free hit warning siren! ${scoreTag}.`,
      fan: `FREE HIT TIME! ${bowler} oversteps! ${batsman}, send the next one into the stands! ${scoreTag}!`,
      analyst: `Overstep penalty: ${extras} extra${batsmanRuns ? ` plus ${batsmanRuns} off the bat` : ''} and zero legal-ball progress. ${scoreTag}.`,
    };
  }

  if (extraType === 'bye' || extraType === 'legbye') {
    const label = extraType === 'bye' ? 'bye' : 'leg bye';
    return {
      pro: `${extras} ${label}${extras === 1 ? '' : 's'} conceded by ${bowler} at ${displayOver}. Score moves to ${scoreTag}.`,
      funny: `No bat involved, pure cardio! ${extras} cheeky ${label}${extras === 1 ? '' : 's'} stolen at ${displayOver}. ${scoreTag}.`,
      fan: `Smart running! ${extras} ${label}${extras === 1 ? '' : 's'} added to the board — keep ticking! ${scoreTag}.`,
      analyst: `Extras entry: ${extras} ${label}${extras === 1 ? '' : 's'} (uncharged to ${bowler}). Score ${scoreTag}.`,
    };
  }

  if (batsmanRuns === 6) {
    return {
      pro: pick(
        [
          `SIX! ${batsman} launches ${bowler} clean over the ropes at ${displayOver}! ${scoreTag}.`,
          `MAXIMUM! Huge hit by ${batsman} off ${bowler} — sailed all the way for 6! Now ${scoreTag}.`,
        ],
        seq
      ),
      funny: `Call air traffic control! ${batsman} just sent ${bowler}'s delivery into low Earth orbit for 6! ${scoreTag}.`,
      fan: `BOOOOOM! MASSIVE SIX BY ${batsman}! ${bowler} has no answers! Crowd going CRAZY! ${scoreTag}!`,
      analyst: `High-value delivery at ${displayOver}: 6 runs off ${bowler} pushes the rate to ${runRate} (${scoreTag}).`,
    };
  }

  if (batsmanRuns === 4) {
    return {
      pro: pick(
        [
          `FOUR! Crisp stroke from ${batsman} off ${bowler} races to the fence at ${displayOver}. ${scoreTag}.`,
          `BOUNDARY! ${batsman} finds the gap cleanly against ${bowler} for 4. Score: ${scoreTag}.`,
        ],
        seq
      ),
      funny: `Fielders didn't even bother chasing that one! ${batsman} paints a crisp 4 off ${bowler}. ${scoreTag}.`,
      fan: `CLASS! What a boundary by ${batsman}! Racing away to the rope for 4! ${scoreTag}!`,
      analyst: `Boundary strike: ${batsman} takes 4 off ${bowler} at ${displayOver}, lifting score to ${scoreTag} (RR ${runRate}).`,
    };
  }

  if (batsmanRuns === 3) {
    return {
      pro: `Good running! ${batsman} drives ${bowler} into the deep and picks up 3 runs. ${scoreTag}.`,
      funny: `Cardio workout complete! ${batsman} sprints 3 hard runs off ${bowler}. ${scoreTag}.`,
      fan: `Brilliant hustle! 3 runs added off ${bowler} — love that energy! ${scoreTag}.`,
      analyst: `High-rotation shot: 3 runs off ${bowler} moves total to ${scoreTag} (RR ${runRate}).`,
    };
  }

  if (batsmanRuns === 2) {
    return {
      pro: `${batsman} works ${bowler} into space and comes back for 2 runs at ${displayOver}. ${scoreTag}.`,
      funny: `Nice and tidy! Two runs pocketed by ${batsman} off ${bowler}. ${scoreTag}.`,
      fan: `Good two! Keeping the scoreboard buzzing at ${displayOver}! ${scoreTag}.`,
      analyst: `Controlled placement: 2 runs off ${bowler} at ${displayOver}, team score ${scoreTag}.`,
    };
  }

  if (batsmanRuns === 1) {
    return {
      pro: `Single for ${batsman} off ${bowler} to rotate the strike at ${displayOver}. ${scoreTag}.`,
      funny: `Politely nudged for 1! ${batsman} passes the baton and stays fresh. ${scoreTag}.`,
      fan: `Keep rotating, smart cricket! 1 run off ${bowler}. ${scoreTag}.`,
      analyst: `Strike rotation: single off ${bowler} keeps momentum steady at ${scoreTag} (RR ${runRate}).`,
    };
  }

  return {
    pro: `Dot ball. Tight line from ${bowler} to ${batsman} at ${displayOver}. Score remains ${scoreTag}.`,
    funny: `Defended with extreme politeness! Zero runs off ${bowler}. ${scoreTag}.`,
    fan: `Ooh tight bowling from ${bowler}! Next ball is going for a boundary though! ${scoreTag}.`,
    analyst: `Pressure builder: dot ball from ${bowler} to ${batsman} at ${displayOver} holds score at ${scoreTag}.`,
  };
}

export function buildGroundedCommentary(ball) {
  return buildCommentaryStyles(ball).pro;
}

/**
 * Generates grounded one-line commentary (with 4 selectable personalities).
 * Never throws; never blocks the live ball broadcast when called asynchronously.
 */
export async function generateBallCommentary(ball) {
  const styles = buildCommentaryStyles(ball);
  const fallback = styles.pro;

  if (!isLlmConfigured()) {
    return { text: fallback, styles, source: 'grounded' };
  }

  const fact = {
    over: ball.displayOver,
    battingTeam: ball.battingTeam,
    bowlingTeam: ball.bowlingTeam,
    batsman: ball.batsman,
    bowler: ball.bowler,
    runsOnBall: ball.runs,
    batsmanRuns: ball.batsmanRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    dismissalType: ball.dismissalType,
    teamScore: `${ball.totalRuns}/${ball.wickets}`,
  };

  const llmText = await generateText({
    systemPrompt:
      'You are a concise cricket commentator. Write EXACTLY ONE lively sentence (max 24 words) describing ONLY the provided delivery JSON. Never invent player names, venues, weather, or any number not present in the JSON.',
    userPrompt: JSON.stringify(fact),
    temperature: 0.45,
    maxTokens: 60,
  });

  if (!llmText) {
    return { text: fallback, styles, source: 'grounded' };
  }

  const singleLine = llmText.replace(/\s+/g, ' ').trim();
  const allowedNums = new Set([
    String(ball.runs),
    String(ball.batsmanRuns),
    String(ball.extras),
    String(ball.totalRuns),
    String(ball.wickets),
    ...ball.displayOver.split('.'),
  ]);
  const foundNums = singleLine.match(/\d+/g) || [];
  const hasBadNumber = foundNums.some((n) => !allowedNums.has(n));
  if (hasBadNumber || singleLine.length > 220) {
    return { text: fallback, styles, source: 'grounded' };
  }

  return { text: singleLine, styles: { ...styles, pro: singleLine }, source: 'llm' };
}

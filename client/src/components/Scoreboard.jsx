import { Sparkles, ClipboardList, Users } from 'lucide-react';

function getChipClass(badge) {
  if (!badge) return 'dot';
  if (badge === 'W') return 'wicket';
  if (badge === '6') return 'six';
  if (badge === '4') return 'four';
  if (badge.includes('WD') || badge.includes('NB') || badge.includes('B') || badge.includes('LB')) return 'extra';
  if (badge === '0') return 'dot';
  return '';
}

export function Scoreboard({ match, scorecard, winProbability, onlineCount, inningsSummaries = [], onOpenScorecard, onSelectPlayer, lastSeq }) {
  if (!scorecard) {
    return (
      <section className="scoreboard-card" aria-label="Live scoreboard">
        <div className="empty-state">
          <div className="spinner" aria-hidden="true" />
          <span>Loading live match centre...</span>
        </div>
      </section>
    );
  }

  const cur = scorecard.current;
  const inn1 = scorecard.innings1;
  const latestSummary = inningsSummaries[0];
  const maxOvers = scorecard.oversPerInnings || 20;
  const maxBalls = maxOvers * 6;
  const progressPct = Math.min(100, Math.round(((cur.legalBalls || 0) / maxBalls) * 100));
  const currentOverNum = Math.floor((cur.legalBalls || 0) / 6) + 1;
  const phaseLabel =
    scorecard.status === 'completed'
      ? 'FINAL'
      : scorecard.status === 'upcoming'
        ? 'PRE-MATCH'
        : currentOverNum <= Math.min(6, Math.ceil(maxOvers * 0.3))
          ? 'POWERPLAY'
          : currentOverNum >= Math.max(maxOvers - 3, Math.ceil(maxOvers * 0.75))
            ? currentOverNum === maxOvers
              ? 'FINAL OVER'
              : 'DEATH OVERS'
            : 'MIDDLE OVERS';

  return (
    <section className="scoreboard-card signature-card ticket-board" aria-label="Live scoreboard" aria-live="polite">
      {/* Subtle signature stadium pitch & seam SVG watermark */}
      <svg className="stadium-arc-bg" viewBox="0 0 360 180" fill="none" aria-hidden="true">
        <circle cx="290" cy="40" r="115" stroke="url(#sbArcGrad)" strokeWidth="1.2" opacity="0.24" />
        <circle cx="290" cy="40" r="82" stroke="url(#sbArcGrad)" strokeWidth="1" strokeDasharray="5 5" opacity="0.22" />
        <path d="M235 16 C268 48, 268 92, 235 124" stroke="url(#sbArcGrad)" strokeWidth="2.2" strokeDasharray="6 5" strokeLinecap="round" opacity="0.18" />
        {/* Minimalist wickets silhouette */}
        <line x1="284" y1="22" x2="284" y2="62" stroke="url(#sbArcGrad)" strokeWidth="2.2" strokeLinecap="round" opacity="0.22" />
        <line x1="291" y1="22" x2="291" y2="62" stroke="url(#sbArcGrad)" strokeWidth="2.2" strokeLinecap="round" opacity="0.22" />
        <line x1="298" y1="22" x2="298" y2="62" stroke="url(#sbArcGrad)" strokeWidth="2.2" strokeLinecap="round" opacity="0.22" />
        <line x1="283" y1="21" x2="299" y2="21" stroke="url(#sbArcGrad)" strokeWidth="2.2" strokeLinecap="round" opacity="0.22" />
        <defs>
          <linearGradient id="sbArcGrad" x1="175" y1="0" x2="360" y2="160" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F97316" />
            <stop offset="1" stopColor="#E11D48" />
          </linearGradient>
        </defs>
      </svg>

      <div className="sb-top-row">
        <div className="sb-title-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
            <span className="cricket-ball-anim" aria-hidden="true" />
            <h1>{match?.title || 'Live Cricket Match'}</h1>
            <span className="phase-pill">{phaseLabel}</span>
          </div>
          <div className="sb-venue">
            {match?.venue || 'Stadium'} • Innings {scorecard.innings} of 2 • Ball #{lastSeq}
            <span style={{ marginLeft: 8, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Users size={12} aria-hidden="true" /> {onlineCount || 1} watching
            </span>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onOpenScorecard}>
          <ClipboardList size={14} aria-hidden="true" />
          Full Scorecard
        </button>
      </div>

      <div className="sb-score-grid ticket-grid">
        {/* Main Score Stub */}
        <div className="ticket-main-stub">
          <div className="sb-main-score">
            <span className="team-tag">{cur.battingShort}</span>
            <span key={`${cur.totalRuns}-${cur.wickets}`} className="big-score score-pop">
              {cur.totalRuns}/{cur.wickets}
            </span>
            <span className="overs-text">({cur.overs} ov)</span>
          </div>

          <div className="sb-rates">
            <span>CRR <strong>{cur.runRate.toFixed(2)}</strong></span>
            {scorecard.target != null && (
              <>
                <span>Target <strong>{scorecard.target}</strong></span>
                <span>RRR <strong>{scorecard.requiredRate != null ? scorecard.requiredRate.toFixed(2) : '—'}</strong></span>
              </>
            )}
            <span>Pship <strong>{cur.partnership?.runs ?? 0}</strong> ({cur.partnership?.balls ?? 0})</span>
          </div>

          {scorecard.status === 'upcoming' && (
            <div className="sb-chase-pill">
              Upcoming match — toss coming up shortly
            </div>
          )}
          {scorecard.result ? (
            <div className="sb-chase-pill">{scorecard.result}</div>
          ) : scorecard.target != null ? (
            <div className="sb-chase-pill">
              {cur.battingShort} need {scorecard.runsNeeded} off {scorecard.ballsRemaining} balls
            </div>
          ) : inn1 && scorecard.innings === 1 && match?.tossSummary ? (
            <div className="sb-venue" style={{ marginTop: 6 }}>{match.tossSummary}</div>
          ) : null}

          {scorecard.innings === 2 && inn1 && (
            <div className="sb-venue" style={{ marginTop: 5 }}>
              1st Inn: {inn1.battingShort} {inn1.totalRuns}/{inn1.wickets} ({inn1.overs} ov)
            </div>
          )}
        </div>

        {/* Crease (Clickable players open Profile Card) */}
        <div className="sb-crease" aria-label="Batters and bowler at crease">
          {cur.striker && (
            <button type="button" className="crease-row crease-btn" onClick={() => onSelectPlayer?.(cur.striker.name)}>
              <span className="crease-name">
                <span className="striker-dot" aria-label="On strike" />
                {cur.striker.name}*
              </span>
              <span className="crease-stat">
                <strong>{cur.striker.runs}</strong> ({cur.striker.balls}) • SR {cur.striker.strikeRate}
              </span>
            </button>
          )}
          {cur.nonStriker && (
            <button type="button" className="crease-row crease-btn" onClick={() => onSelectPlayer?.(cur.nonStriker.name)}>
              <span className="crease-name" style={{ paddingLeft: 13 }}>
                {cur.nonStriker.name}
              </span>
              <span className="crease-stat">
                <strong>{cur.nonStriker.runs}</strong> ({cur.nonStriker.balls}) • SR {cur.nonStriker.strikeRate}
              </span>
            </button>
          )}
          <div style={{ borderTop: '1px solid var(--border)', margin: '2px 0' }} />
          {cur.bowler && (
            <button type="button" className="crease-row crease-btn" onClick={() => onSelectPlayer?.(cur.bowler.name)}>
              <span className="crease-name" style={{ color: 'var(--text-secondary)' }}>
                {cur.bowler.name}
              </span>
              <span className="crease-stat">
                <strong>{cur.bowler.wickets}/{cur.bowler.runs}</strong> ({cur.bowler.overs}) • Econ {cur.bowler.economy}
              </span>
            </button>
          )}
        </div>

        {/* This Over */}
        <div className="sb-over-box">
          <div className="sb-over-label">
            <span>This Over</span>
            <span>{cur.currentOverRuns ?? 0} runs</span>
          </div>
          <div className="over-balls-strip" aria-label="Deliveries in current over">
            {(cur.currentOverEvents || []).length === 0 ? (
              <span className="sb-venue">Waiting for first ball of over...</span>
            ) : (
              cur.currentOverEvents.map((b, i) => (
                <span key={`${b}-${i}`} className={`ball-chip ${getChipClass(b)} ${b.length > 2 ? 'rect' : ''}`}>
                  {b}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Unique Innings Phase Progress Track */}
      <div className="phase-track-wrap" aria-label={`Innings progress: ${cur.overs} of ${maxOvers} overs`}>
        <div className="phase-track-labels">
          <span>PP (1–6)</span>
          <span>Middle (7–15)</span>
          <span>Death (16–{maxOvers})</span>
          <strong className="phase-progress-val">{cur.overs} / {maxOvers}.0 ov ({progressPct}%)</strong>
        </div>
        <div className="phase-track">
          <span className="phase-tick" style={{ left: '30%' }} aria-hidden="true" />
          <span className="phase-tick" style={{ left: '75%' }} aria-hidden="true" />
          <div className="phase-track-fill" style={{ width: `${progressPct}%` }}>
            <span className="phase-knob" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Transparent Statistical Win Probability Sunset Gauge */}
      {winProbability && (() => {
        const pct = Math.max(0, Math.min(100, winProbability.teamAPct));
        const angle = (pct / 100) * 180;
        const rad = ((180 - angle) * Math.PI) / 180;
        const nx = 60 + 42 * Math.cos(rad);
        const ny = 58 - 42 * Math.sin(rad);
        return (
          <div className="wp-card wp-gauge-layout" aria-label="Win probability">
            <div className="wp-gauge-wrap">
              <svg viewBox="0 0 120 68" className="wp-gauge-svg" aria-hidden="true">
                <defs>
                  <linearGradient id="gaugeSunset" x1="0" y1="60" x2="120" y2="60" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fb923c" />
                    <stop offset="55%" stopColor="#ea580c" />
                    <stop offset="100%" stopColor="#e11d48" />
                  </linearGradient>
                </defs>
                <path d="M18 58 A42 42 0 0 1 102 58" fill="none" stroke="#f4eee6" strokeWidth="9" strokeLinecap="round" />
                <path
                  d="M18 58 A42 42 0 0 1 102 58"
                  fill="none"
                  stroke="url(#gaugeSunset)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray="131.95"
                  strokeDashoffset={131.95 * (1 - pct / 100)}
                  style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
                <circle cx={nx} cy={ny} r="5.5" fill="#ffffff" stroke="#ea580c" strokeWidth="3" style={{ transition: 'all 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }} />
              </svg>
              <span className="wp-gauge-center">{pct}%</span>
            </div>

            <div className="wp-gauge-info">
              <div className="wp-labels">
                <span>
                  <strong>{winProbability.teamA}</strong> {winProbability.teamAPct}%
                </span>
                <span className="seq-tag">Win Odds · Statistical Model</span>
                <span>
                  {winProbability.teamBPct}% <strong>{winProbability.teamB}</strong>
                </span>
              </div>
              <div className="wp-bar lg">
                <div className="wp-fill-a" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        );
      })()}

      {/* G2: AI Innings Summary */}
      {latestSummary && (
        <div className="summary-banner" role="region" aria-label="Innings Summary">
          <h3>
            <Sparkles size={13} style={{ verticalAlign: -2, marginRight: 5 }} aria-hidden="true" />
            Innings {latestSummary.innings} Summary — {latestSummary.battingTeam}
          </h3>
          <p>{latestSummary.summary}</p>
          <ul>
            {(latestSummary.highlights || []).map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

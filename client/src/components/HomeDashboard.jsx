import { useState } from 'react';
import {
  Flame,
  Trophy,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Newspaper,
  ClipboardList,
  X,
  BarChart3,
  Target,
  MessageSquare,
  Radio,
  Users,
  Zap,
  ChevronRight,
} from 'lucide-react';

const TOURNAMENTS = [
  {
    id: 'ipl-2026',
    name: 'IPL 2026',
    tag: 'T20 League',
    desc: 'High-voltage franchise cricket action',
    teams: '10 Teams • 74 Matches',
    venue: 'Mumbai, Bengaluru, Chennai, Ahmedabad',
    status: 'Featured Season',
    targetMatchId: 'demo',
    targetTab: 'feed',
    accent: '#ea580c',
  },
  {
    id: 't20-wc',
    name: 'ICC T20 World Cup',
    tag: 'International',
    desc: 'Global championship live coverage',
    teams: '20 Nations • Group & Knockouts',
    venue: 'Wankhede, MCG, Lord’s, Barbados',
    status: 'Live Coverage',
    targetMatchId: 'demo',
    targetTab: 'stats',
    accent: '#e11d48',
  },
  {
    id: 'champions-series',
    name: 'Champions Series',
    tag: 'Bilateral',
    desc: 'IND vs AUS & ENG vs SA live',
    teams: 'IND, AUS, ENG, SA',
    venue: "Wankhede Stadium & Lord's",
    status: 'Match Live Now',
    targetMatchId: 'eng-sa-odi',
    targetTab: 'feed',
    accent: '#d97706',
  },
  {
    id: 'asia-cup',
    name: 'Asia Cup',
    tag: 'Tournament',
    desc: 'Classic rivalries under the lights',
    teams: '6 Asian Giants • T20 Format',
    venue: 'Dubai, Colombo, Mumbai',
    status: 'Upcoming',
    targetMatchId: 'demo',
    targetTab: 'predict',
    accent: '#0284c7',
  },
];

const NEWS = [
  {
    id: 1,
    tag: 'Match Analytics',
    title: 'Live Momentum & Win Probability',
    summary: 'Track over-by-over Manhattan runs, wicket clusters, cumulative run rate, and statistical win odds updated every delivery.',
    cta: 'Open Stats & Graph',
    icon: BarChart3,
    targetTab: 'stats',
  },
  {
    id: 2,
    tag: 'Fan Predictions',
    title: 'Predict Overs & Build Your Streak',
    summary: 'Pick 0–5, 6–10, or 11+ before each over begins. Score +10 exact, +3 adjacent, and climb the real-time leaderboard.',
    cta: 'Predict Next Over',
    icon: Target,
    targetTab: 'predict',
  },
  {
    id: 3,
    tag: 'Krikbuzz AI',
    title: 'Ask the Match with Zero Hallucination',
    summary: 'Query top scorers, win probability, team comparisons, or player stats — computed live from match data with voice input.',
    cta: 'Ask Krikbuzz AI',
    icon: Sparkles,
    targetTab: 'ask',
  },
];

function getBallChipClass(badge) {
  if (!badge) return 'dot';
  if (badge === 'W') return 'wicket';
  if (badge === '6') return 'six';
  if (badge === '4') return 'four';
  if (badge.includes('WD') || badge.includes('NB') || badge.includes('B') || badge.includes('LB')) return 'extra';
  if (badge === '0') return 'dot';
  return '';
}

export function HomeDashboard({
  matches,
  liveScorecard,
  insights,
  leaderboard,
  onlineCount,
  onOpenMatch,
  onSelectPlayer,
  onOpenScorecard,
}) {
  const [filter, setFilter] = useState('all');
  const [activeTournament, setActiveTournament] = useState(null);

  const liveMatch = matches.find((m) => m.status === 'live') || matches[0];
  const liveCard = liveMatch?.id === 'demo' && liveScorecard ? liveScorecard : liveMatch?.scorecard;
  const cur = liveCard?.current;
  const filteredMatches = matches.filter((m) => (filter === 'all' ? true : m.status === filter));
  const topBat = insights?.topBatters?.[0];
  const topBowl = insights?.topBowlers?.[0];
  const wp = insights?.winProbability;
  const totalFours = (liveCard?.innings1?.fours || 0) + (liveCard?.innings2?.fours || 0);
  const totalSixes = (liveCard?.innings1?.sixes || 0) + (liveCard?.innings2?.sixes || 0);

  const jumpToDemoTab = (tabId) => {
    onOpenMatch(liveMatch?.id || 'demo', tabId);
  };

  return (
    <div className="dash-wrap">
      {/* 1. Editorial Hero Masthead + Live Match Spotlight */}
      <section className="dash-hero signature-card" aria-label="Krikbuzz Live overview">
        {/* Original subtle cricket seam & stadium ring motif */}
        <svg className="stadium-arc-bg hero-arc" viewBox="0 0 420 260" fill="none" aria-hidden="true">
          <circle cx="330" cy="130" r="145" stroke="url(#heroArcGrad)" strokeWidth="1.2" opacity="0.2" />
          <circle cx="330" cy="130" r="102" stroke="url(#heroArcGrad)" strokeWidth="1" strokeDasharray="6 6" opacity="0.2" />
          <path d="M268 42 C310 92, 310 168, 268 218" stroke="url(#heroArcGrad)" strokeWidth="2.4" strokeDasharray="7 5" strokeLinecap="round" opacity="0.16" />
          <path d="M392 42 C350 92, 350 168, 392 218" stroke="url(#heroArcGrad)" strokeWidth="2.4" strokeDasharray="7 5" strokeLinecap="round" opacity="0.16" />
          <defs>
            <linearGradient id="heroArcGrad" x1="185" y1="0" x2="420" y2="260" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F97316" />
              <stop offset="1" stopColor="#E11D48" />
            </linearGradient>
          </defs>
        </svg>
        <div className="dash-hero-left">
          <div className="hero-badge">
            <span className="cricket-ball-anim" aria-hidden="true" />
            Live Cricket • Real-Time Match Centre
          </div>
          <h1 className="hero-title">
            Every ball, live and <span className="sunset-text">electric</span>.
          </h1>
          <p className="hero-sub">
            Sub-second score updates, 4 AI commentary personalities, transparent win probability, over predictions, fan chat, and voice-powered match Q&amp;A.
          </p>

          <div className="hero-cta-row">
            {liveMatch && (
              <button type="button" className="btn-primary btn-lg" onClick={() => onOpenMatch(liveMatch.id, 'feed')}>
                <Radio size={15} aria-hidden="true" />
                Enter Live Match Centre
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
            <button type="button" className="btn-secondary btn-lg" onClick={() => jumpToDemoTab('ask')}>
              <Sparkles size={15} aria-hidden="true" />
              Ask Krikbuzz AI
            </button>
          </div>

          {/* Live Compact Telemetry Strip */}
          <div className="hero-kpi-strip" aria-label="Live match highlights">
            <div className="kpi-item">
              <span className="kpi-label">Run Rate</span>
              <strong className="kpi-val">{cur ? cur.runRate.toFixed(2) : '—'}</strong>
            </div>
            <div className="kpi-divider" aria-hidden="true" />
            <div className="kpi-item">
              <span className="kpi-label">Boundaries</span>
              <strong className="kpi-val">{totalFours}×4 • {totalSixes}×6</strong>
            </div>
            <div className="kpi-divider" aria-hidden="true" />
            <div className="kpi-item">
              <span className="kpi-label">Watching</span>
              <strong className="kpi-val">
                <Users size={13} style={{ verticalAlign: -1, marginRight: 4, color: 'var(--accent)' }} aria-hidden="true" />
                {onlineCount}
              </strong>
            </div>
          </div>
        </div>

        {/* Featured Live Match Spotlight Card */}
        {liveMatch && (
          <button
            type="button"
            className="dash-spotlight"
            onClick={() => onOpenMatch(liveMatch.id, 'feed')}
          >
            <div className="spot-top">
              <span className="status-pill live">
                <span className="pulse-dot" aria-hidden="true" /> LIVE NOW
              </span>
              <span className="spot-format">{liveMatch.format} • Innings {liveCard?.innings || 1}</span>
            </div>

            <div className="spot-title">{liveMatch.title}</div>
            <div className="spot-venue">{liveMatch.venue}</div>

            {cur && (
              <div className="spot-score-block">
                <div className="spot-score-row">
                  <span className="team-tag">{cur.battingShort}</span>
                  <span className="spot-score">
                    {cur.totalRuns}/{cur.wickets}
                  </span>
                  <span className="overs-text">({cur.overs} ov)</span>
                </div>
                {liveCard?.target != null && (
                  <div className="spot-chase-line">
                    Target {liveCard.target} • Need {liveCard.runsNeeded} off {liveCard.ballsRemaining} balls
                  </div>
                )}
              </div>
            )}

            {/* Current Over Balls Preview */}
            {cur?.currentOverEvents?.length > 0 && (
              <div className="spot-over-row">
                <span className="seq-tag">This Over:</span>
                <div className="spot-balls">
                  {cur.currentOverEvents.slice(-6).map((b, i) => (
                    <span key={`${b}-${i}`} className={`ball-chip sm ${getBallChipClass(b)} ${b.length > 2 ? 'rect' : ''}`}>
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {wp && (
              <div className="wp-mini">
                <div className="wp-labels">
                  <span>{wp.teamAShort} <strong>{wp.teamAPct}%</strong></span>
                  <span className="seq-tag">Win Odds</span>
                  <span><strong>{wp.teamBPct}%</strong> {wp.teamBShort}</span>
                </div>
                <div className="wp-bar">
                  <div className="wp-fill-a" style={{ width: `${wp.teamAPct}%` }} />
                </div>
              </div>
            )}

            <div className="spot-footer">
              <span>Open Live Commentary &amp; Predictions</span>
              <ChevronRight size={15} aria-hidden="true" />
            </div>
          </button>
        )}
      </section>

      {/* 2. Quick Feature Launch Bar */}
      <section className="quick-launch-grid" aria-label="Quick actions">
        {[
          { id: 'feed', label: 'AI Commentary', sub: '4 live personas', icon: Radio },
          { id: 'predict', label: 'Predict Over', sub: '+10 exact pts', icon: Target },
          { id: 'chat', label: 'Live Fan Chat', sub: 'AI moderated', icon: MessageSquare },
          { id: 'stats', label: 'Momentum Graph', sub: 'Runs & wickets', icon: BarChart3 },
          { id: 'board', label: 'Leaderboard', sub: `${leaderboard.length} fans ranked`, icon: Trophy },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="launch-tile"
              onClick={() => jumpToDemoTab(item.id)}
            >
              <span className="launch-icon" aria-hidden="true">
                <Icon size={17} />
              </span>
              <span className="launch-text">
                <strong>{item.label}</strong>
                <span>{item.sub}</span>
              </span>
            </button>
          );
        })}
      </section>

      {/* 3. Matches Section (Balanced Full-Width Grid) */}
      <section className="home-section" aria-label="Matches">
        <div className="section-head">
          <h2>
            <Flame size={18} color="var(--accent)" aria-hidden="true" /> Matches
            <span className="count-pill">{filteredMatches.length}</span>
          </h2>
          <div className="filter-pills" role="tablist" aria-label="Filter matches">
            {[
              { id: 'all', label: 'All' },
              { id: 'live', label: 'Live' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Completed' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`chip-btn ${filter === f.id ? 'active-chip' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`dash-matches-grid ${filteredMatches.length === 1 ? 'single' : ''}`}>
          {filteredMatches.length === 0 ? (
            <div className="dash-empty-card">
              <Zap size={24} color="var(--accent)" aria-hidden="true" />
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>No {filter} matches right now</div>
              <div className="sb-venue">Follow the live IND vs AUS T20 thriller updating every ball.</div>
              {liveMatch && (
                <button type="button" className="btn-primary" style={{ marginTop: 4 }} onClick={() => onOpenMatch(liveMatch.id, 'feed')}>
                  Watch Live {liveMatch.teamAShort} vs {liveMatch.teamBShort}
                </button>
              )}
            </div>
          ) : (
            filteredMatches.map((m) => {
              const card = m.id === 'demo' && liveScorecard ? liveScorecard : m.scorecard;
              const isLive = m.status === 'live';
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`dash-match-card ${isLive ? 'is-live' : ''}`}
                  onClick={() => onOpenMatch(m.id, 'feed')}
                >
                  <div className="dmc-top">
                    <span className={`status-pill ${isLive ? 'live' : 'offline'}`}>
                      {isLive && <span className="pulse-dot" aria-hidden="true" />}
                      {m.status}
                    </span>
                    <span className="seq-tag">{m.format} • {m.venue}</span>
                  </div>

                  <div className="dmc-teams">
                    <div className="dmc-team-row">
                      <span className="dmc-team-name">
                        <span className="team-dot" aria-hidden="true">{m.teamAShort.slice(0, 2)}</span>
                        <strong>{m.teamA}</strong>
                      </span>
                      <span className="dmc-score">
                        {card?.innings1 && (card.innings1.battingShort === m.teamAShort)
                          ? `${card.innings1.totalRuns}/${card.innings1.wickets} (${card.innings1.overs})`
                          : isLive
                            ? '0/0'
                            : 'Yet to bat'}
                      </span>
                    </div>
                    <div className="dmc-team-row">
                      <span className="dmc-team-name">
                        <span className="team-dot alt" aria-hidden="true">{m.teamBShort.slice(0, 2)}</span>
                        <strong>{m.teamB}</strong>
                      </span>
                      <span className="dmc-score">
                        {card?.innings2 && (card.innings2.battingShort === m.teamBShort)
                          ? `${card.innings2.totalRuns}/${card.innings2.wickets} (${card.innings2.overs})`
                          : isLive
                            ? 'Yet to bat'
                            : 'Scheduled'}
                      </span>
                    </div>
                  </div>

                  <div className="dmc-footer">
                    <span className="dmc-note">
                      {card?.result ||
                        (card?.target != null
                          ? `Need ${card.runsNeeded} off ${card.ballsRemaining} balls`
                          : card?.current
                            ? `CRR ${card.current.runRate.toFixed(2)}`
                            : m.tossSummary)}
                    </span>
                    <span className="card-action-link" style={{ marginTop: 0 }}>
                      {isLive ? 'Match Centre' : 'Preview'} <ArrowRight size={13} aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* 4. Equal-Height Two-Column Section: Top Performers + Featured Tournaments */}
      <div className="dash-two-col">
        <section className="panel-card dash-fill-card">
          <div className="panel-header">
            <h2>
              <TrendingUp size={17} color="var(--accent)" aria-hidden="true" /> Top Performers (Live)
            </h2>
            <button type="button" className="text-link-btn" onClick={onOpenScorecard}>
              <ClipboardList size={13} aria-hidden="true" /> Full Scorecard
            </button>
          </div>
          <div className="panel-body dash-col-body">
            {topBat ? (
              <button type="button" className="performer-tile" onClick={() => onSelectPlayer(topBat)}>
                <span className="avatar-circle sunset">{topBat.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>
                <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                  <div className="perf-tag">Leading Scorer</div>
                  <div className="perf-name">{topBat.name} <span className="seq-tag">({topBat.team})</span></div>
                </div>
                <div className="perf-stat">
                  <strong>{topBat.runs}</strong>
                  <span>{topBat.balls}b • SR {topBat.strikeRate}</span>
                </div>
              </button>
            ) : (
              <button type="button" className="performer-tile" onClick={() => jumpToDemoTab('feed')}>
                <span className="sb-venue">Waiting for live batting stats — Open feed</span>
              </button>
            )}

            {topBowl && (
              <button type="button" className="performer-tile" onClick={() => onSelectPlayer(topBowl)}>
                <span className="avatar-circle rose">{topBowl.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>
                <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                  <div className="perf-tag">Leading Bowler</div>
                  <div className="perf-name">{topBowl.name} <span className="seq-tag">({topBowl.team})</span></div>
                </div>
                <div className="perf-stat">
                  <strong>{topBowl.wickets}/{topBowl.runsConceded}</strong>
                  <span>{topBowl.overs} ov • Econ {topBowl.economy}</span>
                </div>
              </button>
            )}

            <div className="mini-lb" style={{ marginTop: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="perf-tag">Top Predictors</span>
                <button type="button" className="text-link-btn" onClick={() => jumpToDemoTab('board')}>
                  View All <ArrowRight size={12} aria-hidden="true" />
                </button>
              </div>
              {leaderboard.length === 0 ? (
                <button type="button" className="mini-lb-row clickable-row" onClick={() => jumpToDemoTab('predict')}>
                  <span style={{ color: 'var(--text-muted)' }}>No scored picks yet — make the first prediction!</span>
                  <span className="pts-badge pending">Predict →</span>
                </button>
              ) : (
                leaderboard.slice(0, 3).map((r) => (
                  <button
                    key={r.userId}
                    type="button"
                    className="mini-lb-row clickable-row"
                    onClick={() => jumpToDemoTab('board')}
                  >
                    <span>
                      <strong>#{r.rank}</strong> {r.name}
                    </span>
                    <span className="pts-badge exact">{r.points} pts</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="panel-card dash-fill-card">
          <div className="panel-header">
            <h2>
              <Trophy size={17} color="var(--six)" aria-hidden="true" /> Featured Tournaments
            </h2>
            <span className="seq-tag">4 series</span>
          </div>
          <div className="panel-body dash-tourn-grid">
            {TOURNAMENTS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="dash-tourn-card"
                onClick={() => setActiveTournament(t)}
              >
                <div className="dt-accent" style={{ background: t.accent }} aria-hidden="true" />
                <span className="perf-tag">{t.tag}</span>
                <div className="mc-title" style={{ marginTop: 4 }}>{t.name}</div>
                <div className="sb-venue" style={{ flex: 1 }}>{t.desc}</div>
                <div className="card-action-link">
                  {t.status} <ArrowRight size={12} aria-hidden="true" />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* 5. Symmetrical 3-Column Feature & AI Insights Grid */}
      <section className="home-section" aria-label="Trending and AI insights">
        <div className="section-head">
          <h2>
            <Newspaper size={18} color="var(--accent)" aria-hidden="true" /> Explore Krikbuzz Features
          </h2>
        </div>
        <div className="dash-three-col">
          {NEWS.map((n, idx) => {
            const Icon = n.icon;
            return (
              <button
                key={n.id}
                type="button"
                className="dash-feature-card editorial-card"
                onClick={() => jumpToDemoTab(n.targetTab)}
              >
                <span className="editorial-num" aria-hidden="true">0{idx + 1}</span>
                <span className="feature-icon-box" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span className="perf-tag">{n.tag}</span>
                <div className="mc-title" style={{ marginTop: 4 }}>{n.title}</div>
                <p className="sb-venue" style={{ lineHeight: 1.5, margin: '6px 0 12px', flex: 1 }}>
                  {n.summary}
                </p>
                <div className="card-action-link" style={{ marginTop: 'auto' }}>
                  {n.cta} <ArrowRight size={13} aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Polished Minimal Footer */}
      <footer className="dash-footer">
        <div className="footer-brand">
          <span className="brand-mark sm" aria-hidden="true">K</span>
          <div>
            <strong>Krikbuzz <span className="sunset-text">Live</span></strong>
            <div className="seq-tag">Real-time cricket match centre • Node.js • React • MySQL</div>
          </div>
        </div>
        <div className="footer-links">
          <button type="button" className="text-link-btn" onClick={() => jumpToDemoTab('feed')}>Live Feed</button>
          <button type="button" className="text-link-btn" onClick={onOpenScorecard}>Scorecard</button>
          <button type="button" className="text-link-btn" onClick={() => jumpToDemoTab('predict')}>Predictions</button>
          <button type="button" className="text-link-btn" onClick={() => jumpToDemoTab('chat')}>Fan Chat</button>
          <button type="button" className="text-link-btn" onClick={() => jumpToDemoTab('ask')}>Ask AI</button>
        </div>
      </footer>

      {/* Tournament Details Modal */}
      {activeTournament && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tourn-modal-title"
          onClick={() => setActiveTournament(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h2 id="tourn-modal-title">{activeTournament.name}</h2>
              <button type="button" className="icon-btn" onClick={() => setActiveTournament(null)} aria-label="Close">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="panel-body">
              <span className="status-pill live" style={{ marginBottom: 10 }}>
                <span className="pulse-dot" aria-hidden="true" /> {activeTournament.status}
              </span>
              <p style={{ margin: '6px 0 14px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                {activeTournament.desc}
              </p>
              <div className="pred-list" style={{ marginTop: 0, marginBottom: 16 }}>
                <div className="pred-row">
                  <span style={{ color: 'var(--text-muted)' }}>Format</span>
                  <strong>{activeTournament.tag}</strong>
                </div>
                <div className="pred-row">
                  <span style={{ color: 'var(--text-muted)' }}>Scale</span>
                  <strong>{activeTournament.teams}</strong>
                </div>
                <div className="pred-row">
                  <span style={{ color: 'var(--text-muted)' }}>Venues</span>
                  <strong style={{ textAlign: 'right' }}>{activeTournament.venue}</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  const t = activeTournament;
                  setActiveTournament(null);
                  onOpenMatch(t.targetMatchId, t.targetTab);
                }}
              >
                Open Match Centre <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

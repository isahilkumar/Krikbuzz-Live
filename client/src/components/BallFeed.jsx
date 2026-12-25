import { useState } from 'react';
import { Radio } from 'lucide-react';

const PERSONAS = [
  { id: 'pro', label: 'Pro' },
  { id: 'funny', label: 'Funny' },
  { id: 'fan', label: 'Desi Fan' },
  { id: 'analyst', label: 'Analyst' },
];

const REACTION_BUTTONS = [
  { key: 'six', emoji: '🔥', label: 'Six!' },
  { key: 'shot', emoji: '❤️', label: 'Shot' },
  { key: 'wicket', emoji: '😱', label: 'Wicket' },
  { key: 'funny', emoji: '😂', label: 'Funny' },
  { key: 'bowl', emoji: '👏', label: 'Bowling' },
];

function badgeClass(badge) {
  if (badge === 'W') return 'wicket';
  if (badge === '6') return 'six';
  if (badge === '4') return 'four';
  if (badge && (badge.includes('WD') || badge.includes('NB') || badge.includes('B') || badge.includes('LB'))) return 'extra';
  if (badge === '0') return 'dot';
  return '';
}

export function BallFeed({ balls, reactions = {}, onReact, onSelectPlayer }) {
  const [persona, setPersona] = useState('pro');

  return (
    <section className="panel-card" aria-label="Ball-by-ball commentary feed">
      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h2>
          <Radio size={16} color="var(--accent)" aria-hidden="true" />
          AI Ball-by-Ball Commentary
        </h2>
        <div className="persona-switcher" role="radiogroup" aria-label="Commentary personality">
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={persona === p.id}
              className={`persona-pill ${persona === p.id ? 'active' : ''}`}
              onClick={() => setPersona(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Stadium Fan Reactions Bar */}
      <div className="reaction-bar" aria-label="Live fan reactions">
        {REACTION_BUTTONS.map((r) => (
          <button
            key={r.key}
            type="button"
            className="reaction-btn"
            onClick={() => onReact?.(r.key)}
            title={`React: ${r.label}`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="rx-label">{r.label}</span>
            <span className="rx-count">{reactions[r.key] || 0}</span>
          </button>
        ))}
      </div>

      {balls.length === 0 ? (
        <div className="empty-state">
          <span>Waiting for the first delivery...</span>
        </div>
      ) : (
        <div className="feed-list seam-feed" role="log" aria-live="polite" aria-relevant="additions">
          {balls.map((ball, idx) => {
            const text = ball.commentaryStyles?.[persona] || ball.commentary;
            const kind = badgeClass(ball.badge);
            return (
              <article key={ball.seq} className={`feed-item seam-item ${idx === 0 ? 'is-latest' : ''}`}>
                <div className="feed-over">{ball.displayOver}</div>
                <div className="seam-node-col">
                  <span className={`ball-chip ${kind} ${String(ball.badge).length > 2 ? 'rect' : ''}`}>
                    {ball.badge}
                  </span>
                </div>
                <div className="feed-content">
                  <div className="feed-meta">
                    <span>
                      <button type="button" className="inline-player-link" onClick={() => onSelectPlayer?.(ball.bowler)}>
                        {ball.bowler}
                      </button>{' '}
                      to{' '}
                      <button type="button" className="inline-player-link" onClick={() => onSelectPlayer?.(ball.batsman)}>
                        {ball.batsman}
                      </button>
                    </span>
                    <span className="seq-tag score-mini-pill">
                      {ball.totalRuns}/{ball.wickets} · #{ball.seq}
                    </span>
                  </div>
                  {text ? (
                    <p className="feed-commentary">{text}</p>
                  ) : (
                    <p className="feed-commentary pending">
                      {ball.isWicket
                        ? `WICKET (${ball.dismissalType}) — AI commentary arriving...`
                        : `${ball.runs} run${ball.runs === 1 ? '' : 's'} — AI commentary arriving...`}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

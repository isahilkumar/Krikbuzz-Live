import { BarChart3, Clock } from 'lucide-react';

export function MomentumChart({ momentum, timeline = [], currentInnings = 1 }) {
  const series = currentInnings === 2 && momentum?.innings2?.length > 0 ? momentum.innings2 : momentum?.innings1 || [];
  const maxRuns = Math.max(12, ...series.map((d) => d.runs));
  const maxRR = Math.max(12, ...series.map((d) => d.runRate));

  const chartW = 520;
  const chartH = 185;
  const padL = 28;
  const padR = 12;
  const padT = 18;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const step = series.length > 0 ? plotW / Math.max(series.length, 6) : plotW / 6;
  const barW = Math.min(28, Math.max(10, step * 0.56));

  const rrPoints = series
    .map((d, i) => {
      const x = padL + i * step + step / 2;
      const y = padT + plotH - (d.runRate / maxRR) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* Momentum Graph Card */}
      <div className="insight-box">
        <div className="insight-head">
          <div className="insight-title">
            <BarChart3 size={15} color="var(--accent)" aria-hidden="true" />
            Live Momentum (Innings {currentInnings === 2 && momentum?.innings2?.length > 0 ? 2 : 1})
          </div>
          <div className="chart-legend" aria-hidden="true">
            <span><i className="leg-box" /> Runs/ov</span>
            <span><i className="leg-dot" /> Wicket</span>
            <span><i className="leg-line" /> RR</span>
          </div>
        </div>

        {series.length === 0 ? (
          <div className="sb-venue" style={{ padding: '18px 0', textAlign: 'center' }}>
            Momentum graph will appear as overs progress.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} width="100%" height="190" role="img" aria-label="Over by over runs and run rate chart">
              {/* Grid lines */}
              {[0, 0.5, 1].map((frac) => {
                const y = padT + plotH - frac * plotH;
                return (
                  <g key={frac}>
                    <line x1={padL} x2={chartW - padR} y1={y} y2={y} stroke="#ebe2d8" strokeDasharray="3 3" />
                    <text x={padL - 5} y={y + 4} textAnchor="end" fontSize="9.5" fill="#78716c" fontFamily="JetBrains Mono, monospace">
                      {Math.round(frac * maxRuns)}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {series.map((d, i) => {
                const cx = padL + i * step + step / 2;
                const h = Math.max(3, (d.runs / maxRuns) * plotH);
                const y = padT + plotH - h;
                const fill = d.runs >= 11 ? '#ea580c' : d.runs >= 6 ? '#fb923c' : '#fed7aa';
                return (
                  <g key={d.over}>
                    <rect
                      x={cx - barW / 2}
                      y={y}
                      width={barW}
                      height={h}
                      rx={4}
                      fill={fill}
                      opacity={d.inProgress ? 0.65 : 1}
                    >
                      <title>{`Over ${d.over}: ${d.runs} runs, ${d.wickets} wkts, RR ${d.runRate} (${d.bowler})`}</title>
                    </rect>
                    <text x={cx} y={y - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#57534e" fontFamily="JetBrains Mono, monospace">
                      {d.runs}
                    </text>
                    {d.wickets > 0 && (
                      <circle cx={cx} cy={Math.max(9, y - 13)} r={4.2} fill="#e11d48">
                        <title>{`${d.wickets} wicket(s) in Over ${d.over}`}</title>
                      </circle>
                    )}
                    <text x={cx} y={chartH - 7} textAnchor="middle" fontSize="9.5" fill="#78716c" fontFamily="JetBrains Mono, monospace">
                      {d.label}
                    </text>
                  </g>
                );
              })}

              {/* Run rate line */}
              {series.length > 1 && (
                <polyline points={rrPoints} fill="none" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </div>
        )}

        {(momentum?.highestOver || momentum?.lowestOver) && (
          <div className="momentum-stats">
            {momentum.highestOver && (
              <div className="mini-stat-tile">
                <span>Highest Over</span>
                <strong>Ov {momentum.highestOver.over} • {momentum.highestOver.runs} runs</strong>
              </div>
            )}
            {momentum.lowestOver && (
              <div className="mini-stat-tile">
                <span>Tightest Over</span>
                <strong>Ov {momentum.lowestOver.over} • {momentum.lowestOver.runs} runs</strong>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Match Timeline */}
      <div className="insight-box">
        <div style={{ fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <Clock size={15} color="var(--accent)" aria-hidden="true" />
          Key Moments Timeline
        </div>
        {timeline.length === 0 ? (
          <div className="sb-venue">Key moments (4s, 6s, wickets, milestones) will appear here.</div>
        ) : (
          <div className="timeline-list">
            {timeline.slice(0, 10).map((ev) => (
              <div key={ev.id} className="timeline-item">
                <span className={`tl-dot ${ev.kind}`} aria-hidden="true" />
                <span className="tl-over">{ev.over}</span>
                <div>
                  <div className="tl-title">{ev.title}</div>
                  <div className="sb-venue">{ev.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

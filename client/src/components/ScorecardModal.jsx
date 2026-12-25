import { X, WifiOff } from 'lucide-react';

function InningsSection({ inn }) {
  if (!inn) return null;
  return (
    <div style={{ marginBottom: 22 }}>
      <div className="sc-innings-head">
        <div>
          <h3>Innings {inn.innings}: {inn.battingTeam}</h3>
          <span className="seq-tag">Run Rate {inn.runRate.toFixed(2)} • {inn.fours} fours • {inn.sixes} sixes</span>
        </div>
        <div className="sc-innings-score">
          <strong>{inn.totalRuns}/{inn.wickets}</strong>
          <span>({inn.overs} ov)</span>
        </div>
      </div>

      <div className="table-scroll">
        <table className="scorecard-table">
          <thead>
            <tr>
              <th>Batter</th>
              <th>Dismissal</th>
              <th className="num">R</th>
              <th className="num">B</th>
              <th className="num">4s</th>
              <th className="num">6s</th>
              <th className="num">SR</th>
            </tr>
          </thead>
          <tbody>
            {(inn.batters || []).map((b) => {
              const isStriker = !b.out && b.name === inn.striker;
              return (
                <tr key={b.name} className={isStriker ? 'row-active' : ''}>
                  <td>
                    <strong>{b.name}</strong>
                    {isStriker && <span className="striker-mark" aria-label="On strike">*</span>}
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{b.dismissal}</td>
                  <td className="num"><strong>{b.runs}</strong></td>
                  <td className="num">{b.balls}</td>
                  <td className="num">{b.fours}</td>
                  <td className="num">{b.sixes}</td>
                  <td className="num">{b.strikeRate}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="sc-extras-bar">
        <span>Extras</span>
        <strong>
          {inn.extras} <span className="seq-tag">(wd {inn.wides}, nb {inn.noballs}, b {inn.byes}, lb {inn.legbyes})</span>
        </strong>
      </div>

      <div className="table-scroll">
        <table className="scorecard-table">
          <thead>
            <tr>
              <th>Bowler</th>
              <th className="num">O</th>
              <th className="num">R</th>
              <th className="num">W</th>
              <th className="num">Econ</th>
              <th className="num">Dots</th>
            </tr>
          </thead>
          <tbody>
            {(inn.bowlers || []).map((bw) => (
              <tr key={bw.name} className={bw.name === inn.currentBowler ? 'row-active' : ''}>
                <td><strong>{bw.name}</strong></td>
                <td className="num">{bw.overs}</td>
                <td className="num">{bw.runs}</td>
                <td className="num"><strong>{bw.wickets}</strong></td>
                <td className="num">{bw.economy}</td>
                <td className="num">{bw.dots}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(inn.fallOfWickets || []).length > 0 && (
        <div className="sc-fow-box">
          <strong>Fall of Wickets</strong>
          <div className="sc-fow-chips">
            {inn.fallOfWickets.map((f) => (
              <span key={`${f.wicket}-${f.over}`} className="fow-chip">
                {f.runs}/{f.wicket} <span>({f.batter}, {f.over})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ScorecardModal({ match, scorecard, isOffline, cachedAt, onClose }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sc-title" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <h2 id="sc-title">Full Scorecard — {match?.title || 'Match'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close scorecard">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="panel-body">
          {isOffline && (
            <div className="offline-banner" style={{ marginBottom: 14 }}>
              <WifiOff size={15} aria-hidden="true" />
              <span>
                Offline mode — showing last cached scorecard
                {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString()}` : ''}.
              </span>
            </div>
          )}

          {!scorecard ? (
            <div className="empty-state">No scorecard data available yet.</div>
          ) : (
            <>
              <InningsSection inn={scorecard.innings1} />
              <InningsSection inn={scorecard.innings2} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import { Trophy } from 'lucide-react';

export function LeaderboardPanel({ leaderboard, currentUserId }) {
  return (
    <div className="panel-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Trophy size={16} color="var(--six)" aria-hidden="true" />
          Live Prediction Leaderboard
        </div>
        <span className="seq-tag">{leaderboard.length} fans</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="empty-state">
          <Trophy size={26} opacity={0.4} aria-hidden="true" />
          <span>No predictions scored yet. Make the first pick!</span>
        </div>
      ) : (
        <table className="lb-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Fan</th>
              <th>Exact</th>
              <th>Close</th>
              <th style={{ textAlign: 'right' }}>Pts</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.map((row) => (
              <tr key={row.userId} className={row.userId === currentUserId ? 'me' : ''}>
                <td className="rank-num">{row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : row.rank}</td>
                <td>
                  <strong>{row.name}</strong>
                  {row.userId === currentUserId && <span className="seq-tag"> (you)</span>}
                </td>
                <td>{row.exactHits}</td>
                <td>{row.closeHits}</td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-strong)' }}>
                  {row.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

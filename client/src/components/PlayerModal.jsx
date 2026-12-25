import { X } from 'lucide-react';

export function PlayerModal({ player, onClose }) {
  if (!player) return null;
  const initials = player.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="player-modal-title" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <h2 id="player-modal-title">Player Performance Card</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close player card">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="panel-body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <span className="avatar-circle sunset lg">{initials}</span>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{player.name}</h3>
              <div className="sb-venue">
                Team: <strong>{player.team}</strong>
                {player.dismissal ? ` • ${player.dismissal}` : ''}
              </div>
            </div>
          </div>

          <div className="perf-tag" style={{ marginBottom: 6 }}>Batting Performance</div>
          <div className="stats-grid-4">
            <div className="stat-box"><span>Runs</span><strong>{player.runs ?? 0}</strong></div>
            <div className="stat-box"><span>Balls</span><strong>{player.balls ?? 0}</strong></div>
            <div className="stat-box"><span>SR</span><strong>{player.strikeRate ?? 0}</strong></div>
            <div className="stat-box"><span>4s / 6s</span><strong>{player.fours ?? 0} / {player.sixes ?? 0}</strong></div>
          </div>

          <div className="perf-tag" style={{ margin: '14px 0 6px' }}>Bowling Performance</div>
          <div className="stats-grid-4">
            <div className="stat-box"><span>Overs</span><strong>{player.overs || '0.0'}</strong></div>
            <div className="stat-box"><span>Wickets</span><strong>{player.wickets ?? 0}</strong></div>
            <div className="stat-box"><span>Econ</span><strong>{player.economy ?? 0}</strong></div>
            <div className="stat-box"><span>Dots</span><strong>{player.dots ?? 0}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
}

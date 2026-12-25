import { useState } from 'react';
import { SlidersHorizontal, Play, Pause, RotateCcw } from 'lucide-react';

const PRESETS = [
  { label: '0 (Dot)', payload: { runs: 0 } },
  { label: '1 Run', payload: { runs: 1 } },
  { label: '2 Runs', payload: { runs: 2 } },
  { label: '4 FOUR', payload: { runs: 4 } },
  { label: '6 SIX', payload: { runs: 6 } },
  { label: 'WICKET', payload: { runs: 0, isWicket: true, dismissalType: 'caught' } },
  { label: 'Wide (+1)', payload: { extraType: 'wide', runs: 0 } },
  { label: 'No-Ball (+1)', payload: { extraType: 'noball', runs: 0 } },
  { label: 'Random Ball', payload: {} },
];

export function AdminPanel({ onSimulate }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const run = async (payload, label) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onSimulate(payload);
      setFeedback({
        type: 'success',
        text: res.ball
          ? `Injected #${res.ball.seq}: ${res.ball.badge} (${res.ball.totalRuns}/${res.ball.wickets} in ${res.ball.overs})`
          : `${label} completed.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-body">
      <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <SlidersHorizontal size={16} color="var(--six)" aria-hidden="true" />
        Admin Match Simulator Controls
      </div>
      <p style={{ margin: '0 0 10px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
        Protected by server-side admin role check (<code>POST /api/matches/:id/simulate</code>).
      </p>

      <div className="admin-ball-grid">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => run(p.payload, p.label)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => run({ action: 'pause' }, 'Pause')}>
          <Pause size={14} aria-hidden="true" /> Pause Auto-Sim
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => run({ action: 'resume' }, 'Resume')}>
          <Play size={14} aria-hidden="true" /> Resume Auto-Sim
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => run({ action: 'reset' }, 'Reset Cycle')}>
          <RotateCcw size={14} aria-hidden="true" /> New Match Cycle
        </button>
      </div>

      {feedback && (
        <div className={`feedback-msg ${feedback.type}`} role="status">
          {feedback.text}
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Target, Lock, CheckCircle2, Flame } from 'lucide-react';

const BUCKETS = [
  { value: '0-5', label: 'Defensive over' },
  { value: '6-10', label: 'Average over' },
  { value: '11+', label: 'High-scoring over' },
];

export function PredictionsPanel({ user, nextSlot, myPredictions, predStats, onSubmit, onOpenAuth }) {
  const [bucket, setBucket] = useState('6-10');
  const [innings, setInnings] = useState(nextSlot?.innings || 1);
  const [over, setOver] = useState(nextSlot?.over || 1);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (nextSlot && over < nextSlot.over && innings === nextSlot.innings) {
      setOver(nextSlot.over);
    }
    if (nextSlot && innings < nextSlot.innings) {
      setInnings(nextSlot.innings);
      setOver(nextSlot.over);
    }
  }, [nextSlot, innings, over]);

  const alreadyPredictedForSelected = myPredictions.some(
    (p) => p.innings === Number(innings) && p.over === Number(over) && p.status === 'pending'
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmit({ innings: Number(innings), over: Number(over), bucket });
      setFeedback({ type: 'success', text: `Locked in "${bucket}" for Innings ${innings}, Over ${over}!` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="panel-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Target size={16} color="var(--accent)" aria-hidden="true" />
          Predict Next Over Runs
        </div>
        <span className="seq-tag">+10 exact • +3 adjacent</span>
      </div>

      {/* Personal Stats & Streak Banner */}
      {user && predStats && (
        <div className="stats-grid-4" style={{ marginBottom: 12 }}>
          <div className="stat-box"><span>Points</span><strong>{predStats.totalPoints}</strong></div>
          <div className="stat-box"><span>Accuracy</span><strong>{predStats.accuracy}%</strong></div>
          <div className="stat-box"><span>Streak</span><strong>{predStats.currentStreak > 0 ? `🔥 ${predStats.currentStreak}` : '0'}</strong></div>
          <div className="stat-box"><span>Best</span><strong>{predStats.bestStreak}</strong></div>
        </div>
      )}

      {user && predStats?.currentStreak >= 2 && (
        <div className="streak-banner" role="status">
          <Flame size={15} aria-hidden="true" /> {predStats.currentStreak} consecutive exact predictions! Keep it rolling!
        </div>
      )}

      <p style={{ margin: '0 0 10px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
        Predictions lock as soon as the first ball of that over is bowled. One pick per over.
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
          <div className="form-field" style={{ marginBottom: 0 }}>
            <label htmlFor="pred-innings">Innings</label>
            <select
              id="pred-innings"
              className="text-input"
              value={innings}
              onChange={(e) => setInnings(Number(e.target.value))}
            >
              <option value={1}>Innings 1</option>
              <option value={2}>Innings 2</option>
            </select>
          </div>
          <div className="form-field" style={{ marginBottom: 0 }}>
            <label htmlFor="pred-over">Over #</label>
            <input
              id="pred-over"
              type="number"
              min={nextSlot?.innings === innings ? nextSlot.over : 1}
              max={20}
              className="text-input"
              value={over}
              onChange={(e) => setOver(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="bucket-grid" role="radiogroup" aria-label="Runs bucket">
          {BUCKETS.map((b) => (
            <button
              key={b.value}
              type="button"
              role="radio"
              aria-checked={bucket === b.value}
              className={`bucket-btn ${bucket === b.value ? 'selected' : ''}`}
              onClick={() => setBucket(b.value)}
            >
              <span className="val">{b.value}</span>
              <span className="lbl">{b.label}</span>
            </button>
          ))}
        </div>

        {nextSlot && (
          <div className="seq-tag" style={{ marginBottom: 10 }}>
            Next open over: Innings {nextSlot.innings}, Over {nextSlot.over}
          </div>
        )}

        <button
          type="submit"
          className="btn-primary"
          style={{ width: '100%' }}
          disabled={submitting || alreadyPredictedForSelected}
        >
          {alreadyPredictedForSelected ? (
            <>
              <CheckCircle2 size={15} aria-hidden="true" /> Already predicted Over {over}
            </>
          ) : user ? (
            submitting ? 'Locking pick...' : `Lock "${bucket}" for Over ${over}`
          ) : (
            <>
              <Lock size={14} aria-hidden="true" /> Sign in to predict
            </>
          )}
        </button>
      </form>

      {feedback && (
        <div className={`feedback-msg ${feedback.type}`} role="alert">
          {feedback.text}
        </div>
      )}

      {user && (
        <div className="pred-list">
          <div className="perf-tag">Your Picks</div>
          {myPredictions.length === 0 ? (
            <div className="sb-venue">No predictions yet. Pick an upcoming over!</div>
          ) : (
            myPredictions.slice(0, 8).map((p) => {
              const cls =
                p.status !== 'scored'
                  ? 'pending'
                  : p.points === 10
                    ? 'exact'
                    : p.points === 3
                      ? 'close'
                      : 'miss';
              return (
                <div key={p.id} className="pred-row">
                  <span>
                    Inn {p.innings} • Ov {p.over} → <strong>{p.bucket}</strong>
                    {p.status === 'scored' && (
                      <span className="seq-tag"> (Actual: {p.actualRuns} / {p.actualBucket})</span>
                    )}
                  </span>
                  <span className={`pts-badge ${cls}`}>
                    {p.status === 'scored' ? `+${p.points} pts` : 'Pending'}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

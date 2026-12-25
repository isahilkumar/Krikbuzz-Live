import { useState } from 'react';
import { X } from 'lucide-react';

export function AuthModal({ onClose, onLogin, onSignup }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        await onLogin({ email, password });
      } else {
        await onSignup({ name, email, password });
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className="modal-card">
        <div className="panel-header">
          <h2 id="auth-title">{mode === 'login' ? 'Sign In to Krikbuzz Live' : 'Create Fan Account'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="panel-body">
          <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
            <button
              type="button"
              className={`btn-secondary ${mode === 'login' ? 'active' : ''}`}
              style={{
                flex: 1,
                borderColor: mode === 'login' ? 'var(--accent)' : undefined,
                color: mode === 'login' ? 'var(--accent-strong)' : undefined,
              }}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Log In
            </button>
            <button
              type="button"
              className={`btn-secondary ${mode === 'signup' ? 'active' : ''}`}
              style={{
                flex: 1,
                borderColor: mode === 'signup' ? 'var(--accent)' : undefined,
                color: mode === 'signup' ? 'var(--accent-strong)' : undefined,
              }}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <div className="form-field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  className="text-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Aarav Sharma"
                />
              </div>
            )}
            <div className="form-field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                className="text-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="fan@example.com"
              />
            </div>
            <div className="form-field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                className="text-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="At least 6 characters"
              />
            </div>

            {error && (
              <div className="feedback-msg error" role="alert" style={{ marginBottom: 10 }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="sb-venue" style={{ marginTop: 12, textAlign: 'center' }}>
            New accounts get the <strong>fan</strong> role. Admin controls require the seeded admin login.
          </p>
        </div>
      </div>
    </div>
  );
}

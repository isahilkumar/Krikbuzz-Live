import { Bell, BellOff, LogOut, User, ClipboardList, Home, Radio } from 'lucide-react';

export function Header({
  view,
  onChangeView,
  wsStatus,
  onlineCount,
  user,
  onOpenAuth,
  onLogout,
  alertsEnabled,
  onToggleAlerts,
  onOpenScorecard,
}) {
  const statusLabel =
    {
      live: 'Live',
      connecting: 'Connecting',
      reconnecting: 'Syncing',
      replaying: 'Catching up',
      offline: 'Offline',
    }[wsStatus] || 'Offline';

  return (
    <header className="site-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand"
          onClick={() => onChangeView('home')}
          aria-label="Krikbuzz Live home"
        >
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="brand-text">
            Krikbuzz <span className="accent">Live</span>
          </span>
        </button>

        <nav className="nav-segment" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-pill ${view === 'home' ? 'active' : ''}`}
            aria-current={view === 'home' ? 'page' : undefined}
            onClick={() => onChangeView('home')}
          >
            <Home size={14} aria-hidden="true" />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`nav-pill ${view === 'match' ? 'active' : ''}`}
            aria-current={view === 'match' ? 'page' : undefined}
            onClick={() => onChangeView('match')}
          >
            <Radio size={14} aria-hidden="true" />
            <span>Live Match</span>
          </button>
        </nav>

        <div className="header-actions">
          <span
            className={`status-pill ${wsStatus}`}
            role="status"
            aria-live="polite"
            title={`${onlineCount} fans watching live`}
          >
            <span className="pulse-dot" aria-hidden="true" />
            <span>{statusLabel}</span>
            {wsStatus === 'live' && onlineCount > 0 && (
              <span className="status-count">· {onlineCount}</span>
            )}
          </span>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenScorecard}
            title="Full Scorecard (Offline Ready)"
            aria-label="Open full scorecard"
          >
            <ClipboardList size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`icon-btn ${alertsEnabled ? 'active' : ''}`}
            onClick={onToggleAlerts}
            title={alertsEnabled ? 'Wicket alerts on' : 'Enable wicket push alerts'}
            aria-label={alertsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
            aria-pressed={alertsEnabled}
          >
            {alertsEnabled ? (
              <Bell size={16} aria-hidden="true" />
            ) : (
              <BellOff size={16} aria-hidden="true" />
            )}
          </button>

          {user ? (
            <div className="user-group">
              <span className="user-chip" title={`${user.email} (${user.role})`}>
                <User size={14} aria-hidden="true" />
                <span className="user-name">{user.name.split(' ')[0]}</span>
                {user.role === 'admin' && <span className="role-chip">Admin</span>}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={15} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button type="button" className="btn-primary header-signin" onClick={onOpenAuth}>
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

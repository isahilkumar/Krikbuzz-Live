import { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, ShieldCheck, Trash2, Users, LogIn, Sparkles, ArrowRight } from 'lucide-react';

const REACTIONS = ['What a shot! 🔥', 'Come on bowlers! 💪', 'Massive SIX incoming!', 'Big wicket needed!'];

function looksLikeQuestion(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return false;
  return (
    t.includes('?') ||
    /^(what|who|how|when|where|which|why|compare|analyze|analyse)\b/.test(t) ||
    /\b(score|top scorer|best bowler|run rate|wickets|target|win probability|last ball)\b/.test(t)
  );
}

export function ChatPanel({ user, onlineCount, messages, onSend, onDelete, onOpenAuth, onAskRedirect }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [lastQuestion, setLastQuestion] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendMessage = async (msgText, clearInput = false) => {
    const clean = msgText.trim();
    if (!clean) return;
    if (!user) {
      setError('Please sign in first to post in live fan chat.');
      onOpenAuth();
      return;
    }
    if (cooldown > 0) {
      setError(`Rate limit active — wait ${cooldown}s before sending again.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSend(clean);
      if (looksLikeQuestion(clean)) {
        setLastQuestion(clean);
      } else {
        setLastQuestion(null);
      }
      if (clearInput) setText('');
    } catch (err) {
      if (err.status === 422) {
        setError(`Blocked by AI moderation: ${err.message}`);
      } else if (err.status === 429) {
        const waitSec = err.data?.retryAfterSeconds || 5;
        setCooldown(waitSec);
        setError(`Rate limit hit (max 5 messages / 10s). Try again in ${waitSec}s.`);
      } else if (err.status === 401) {
        setError('Your session expired. Please sign in again.');
        onOpenAuth();
      } else {
        setError(err.message || 'Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId) => {
    setError(null);
    try {
      await onDelete?.(msgId);
    } catch (err) {
      setError(err.message || 'Could not delete message.');
    }
  };

  return (
    <div className="panel-body chat-panel-body">
      <div className="chat-panel-head">
        <div>
          <div className="chat-panel-title">
            <MessageSquare size={16} color="var(--accent)" aria-hidden="true" />
            <span>Live Fan Chat</span>
          </div>
          <div className="chat-panel-sub">
            Fan-to-fan room · Need instant stats?{' '}
            <button
              type="button"
              className="chat-inline-ai-link"
              onClick={() => onAskRedirect?.('')}
            >
              Open Ask AI →
            </button>
          </div>
        </div>
        <span className="seq-tag chat-meta-badges">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <Users size={12} aria-hidden="true" /> {onlineCount || 1} online
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <ShieldCheck size={12} color="var(--accent)" aria-hidden="true" /> 5/10s
          </span>
        </span>
      </div>

      {!user && (
        <div
          className="feedback-msg info"
          style={{ marginTop: 0, marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}
        >
          <span>Sign in to join the live stadium chat &amp; react with fans.</span>
          <button type="button" className="btn-primary" style={{ height: 30, fontSize: '0.76rem', padding: '0 11px' }} onClick={onOpenAuth}>
            <LogIn size={13} aria-hidden="true" /> Sign In
          </button>
        </div>
      )}

      <div className="quick-chips" aria-label="Quick reactions">
        {REACTIONS.map((r) => (
          <button key={r} type="button" className="chip-btn" onClick={() => sendMessage(r, false)} disabled={sending || cooldown > 0}>
            {r}
          </button>
        ))}
      </div>

      <div ref={listRef} className="chat-messages" role="log" aria-live="polite" aria-label="Chat messages">
        {messages.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 8px' }}>
            <span>No messages yet. Kick off the stadium banter!</span>
          </div>
        ) : (
          messages.map((m) => {
            const canDelete = user && (user.id === m.userId || user.role === 'admin');
            const initials = (m.userName || 'F').slice(0, 2).toUpperCase();
            return (
              <div key={m.id} className={`chat-bubble ${m.userId === user?.id ? 'mine' : ''}`}>
                <div className="chat-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="mini-avatar" aria-hidden="true">{initials}</span>
                    <strong>{m.userName}</strong>
                    {m.userRole === 'admin' && <span className="role-chip">Admin</span>}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    {canDelete && (
                      <button
                        type="button"
                        className="msg-delete-btn"
                        title="Delete message"
                        aria-label="Delete message"
                        onClick={() => handleDelete(m.id)}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </div>
                <div className="chat-text">{m.text}</div>
              </div>
            );
          })
        )}
      </div>

      {/* Helpful smart handoff when a user asks a match question inside Fan Chat */}
      {lastQuestion && onAskRedirect && (
        <div className="chat-ai-hint" role="status">
          <Sparkles size={14} color="var(--accent)" aria-hidden="true" />
          <span style={{ flex: 1 }}>
            Want the live answer to <strong>&ldquo;{lastQuestion}&rdquo;</strong>?
          </span>
          <button
            type="button"
            className="btn-primary"
            style={{ height: 28, padding: '0 10px', fontSize: '0.74rem' }}
            onClick={() => {
              const q = lastQuestion;
              setLastQuestion(null);
              onAskRedirect(q);
            }}
          >
            Ask AI <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div className="feedback-msg error" role="alert">
          {error}
        </div>
      )}

      <form
        className="composer-form"
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(text, true);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          className="text-input"
          placeholder={
            cooldown > 0
              ? `Cooling down (${cooldown}s)...`
              : user
                ? 'Chat with fans (use Ask AI tab for stats)...'
                : 'Sign in to post in chat...'
          }
          value={text}
          maxLength={400}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="btn-primary"
          disabled={sending || cooldown > 0 || (user && !text.trim())}
          aria-label="Send message"
        >
          {cooldown > 0 ? `${cooldown}s` : <Send size={15} aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}

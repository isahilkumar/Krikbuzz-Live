import { useState, useEffect, useRef, useCallback } from 'react';
import { Radio, Target, MessageSquare, Sparkles, Trophy, SlidersHorizontal, WifiOff, BarChart3 } from 'lucide-react';
import {
  api,
  getStoredUser,
  setAuthSession,
  clearAuthSession,
  saveOfflineScorecard,
  loadOfflineScorecard,
} from './lib/api.js';
import { createMatchSocket } from './lib/wsClient.js';
import {
  isNotificationSupported,
  requestWicketAlertPermission,
  triggerWicketNotification,
} from './lib/notifications.js';
import { Header } from './components/Header.jsx';
import { HomeDashboard } from './components/HomeDashboard.jsx';
import { Scoreboard } from './components/Scoreboard.jsx';
import { BallFeed } from './components/BallFeed.jsx';
import { MomentumChart } from './components/MomentumChart.jsx';
import { PredictionsPanel } from './components/PredictionsPanel.jsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.jsx';
import { ChatPanel } from './components/ChatPanel.jsx';
import { AskPanel } from './components/AskPanel.jsx';
import { AdminPanel } from './components/AdminPanel.jsx';
import { AuthModal } from './components/AuthModal.jsx';
import { ScorecardModal } from './components/ScorecardModal.jsx';
import { PlayerModal } from './components/PlayerModal.jsx';

export default function App() {
  const [view, setView] = useState('match'); // 'home' | 'match'
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState('demo');
  const [scorecard, setScorecard] = useState(null);
  const [insights, setInsights] = useState(null);
  const [balls, setBalls] = useState([]);
  const [lastSeq, setLastSeq] = useState(0);
  const [onlineCount, setOnlineCount] = useState(1);
  const [reactions, setReactions] = useState({ six: 0, shot: 0, wicket: 0, funny: 0, bowl: 0 });
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [predStats, setPredStats] = useState(null);
  const [inningsSummaries, setInningsSummaries] = useState([]);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [isBrowserOffline, setIsBrowserOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [cachedAt, setCachedAt] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [user, setUser] = useState(() => getStoredUser());
  const [showAuth, setShowAuth] = useState(false);
  const [showScorecard, setShowScorecard] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [activeTab, setActiveTab] = useState('predict');
  const [mobileTab, setMobileTab] = useState('feed');
  const [pendingAskQuestion, setPendingAskQuestion] = useState('');
  const [alertsEnabled, setAlertsEnabled] = useState(
    () => typeof window !== 'undefined' && isNotificationSupported() && Notification.permission === 'granted'
  );
  const [celebration, setCelebration] = useState(null); // { kind: 'wicket'|'six'|'four', title, detail, seq }

  const lastSeqRef = useRef(0);
  const alertsRef = useRef(alertsEnabled);
  alertsRef.current = alertsEnabled;
  const userRef = useRef(user);
  userRef.current = user;

  const selectedMatch = matches.find((m) => m.id === selectedMatchId) || matches[0] || null;

  const updateLastSeq = useCallback((seq) => {
    if (Number.isInteger(seq) && seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
      setLastSeq(seq);
    }
  }, []);

  const flashCelebration = useCallback((payload) => {
    setCelebration(payload);
    setTimeout(() => {
      setCelebration((cur) => (cur?.seq === payload.seq ? null : cur));
    }, 3800);
  }, []);

  const openPlayerByName = useCallback(
    (nameOrObj) => {
      if (!nameOrObj) return;
      if (typeof nameOrObj === 'object') {
        setSelectedPlayer(nameOrObj);
        return;
      }
      const found = insights?.players?.find((p) => p.name === nameOrObj);
      if (found) {
        setSelectedPlayer(found);
      } else {
        setSelectedPlayer({ name: nameOrObj, team: scorecard?.current?.battingShort || '' });
      }
    },
    [insights, scorecard]
  );

  // Track online/offline browser state
  useEffect(() => {
    const onOnline = () => setIsBrowserOffline(false);
    const onOffline = () => setIsBrowserOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Verify stored token on boot
  useEffect(() => {
    if (!user) return;
    api.me()
      .then((res) => {
        if (res.user) setUser(res.user);
      })
      .catch((err) => {
        if (err.status === 401) {
          clearAuthSession();
          setUser(null);
        }
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load match list
  useEffect(() => {
    api.getMatches()
      .then((res) => {
        setMatches(res.matches || []);
        setLoadError(null);
      })
      .catch(() => {
        const cached = loadOfflineScorecard(selectedMatchId);
        if (cached?.scorecard) {
          setScorecard(cached.scorecard);
          setCachedAt(cached.cachedAt);
          setBalls(cached.recentBalls || []);
          setInningsSummaries(cached.inningsSummaries || []);
        } else {
          setLoadError('Unable to reach server. Make sure the backend is running on port 4000.');
        }
      });
  }, [selectedMatchId]);

  // Initial HTTP fetch for chat, reactions, insights, leaderboard, predictions
  useEffect(() => {
    let active = true;
    api.getChat(selectedMatchId, 60)
      .then((res) => active && setChatMessages(res.messages || []))
      .catch(() => {});

    api.getReactions(selectedMatchId)
      .then((res) => active && res.counts && setReactions(res.counts))
      .catch(() => {});

    api.getInsights(selectedMatchId)
      .then((res) => active && res.insights && setInsights(res.insights))
      .catch(() => {});

    api.getLeaderboard(selectedMatchId)
      .then((res) => active && setLeaderboard(res.leaderboard || []))
      .catch(() => {});

    if (user) {
      api.getMyPredictions(selectedMatchId)
        .then((res) => {
          if (!active) return;
          setMyPredictions(res.predictions || []);
          setPredStats(res.stats || null);
        })
        .catch(() => {});
    } else {
      setMyPredictions([]);
      setPredStats(null);
    }

    return () => {
      active = false;
    };
  }, [selectedMatchId, user]);

  // Connect real-time WebSocket hub with zero-loss replay
  useEffect(() => {
    lastSeqRef.current = 0;
    setLastSeq(0);
    setBalls([]);

    const cached = loadOfflineScorecard(selectedMatchId);
    if (cached?.scorecard) {
      setScorecard(cached.scorecard);
      setCachedAt(cached.cachedAt);
    }

    const socket = createMatchSocket({
      matchId: selectedMatchId,
      getLastSeq: () => lastSeqRef.current,
      onStatus: (st) => setWsStatus(st),
      onEvent: (evt) => {
        if (evt.type === 'snapshot') {
          setLoadError(null);
          setCachedAt(null);
          if (evt.scorecard) setScorecard(evt.scorecard);
          if (evt.insights) setInsights(evt.insights);
          if (Number.isInteger(evt.onlineCount)) setOnlineCount(evt.onlineCount);
          if (Array.isArray(evt.recentBalls)) {
            setBalls([...evt.recentBalls].sort((a, b) => b.seq - a.seq));
          }
          if (Array.isArray(evt.leaderboard)) setLeaderboard(evt.leaderboard);
          if (Array.isArray(evt.inningsSummaries)) setInningsSummaries(evt.inningsSummaries);
          if (Number.isInteger(evt.lastSeq)) updateLastSeq(evt.lastSeq);
          if (evt.scorecard) {
            saveOfflineScorecard(selectedMatchId, {
              scorecard: evt.scorecard,
              recentBalls: [...(evt.recentBalls || [])].sort((a, b) => b.seq - a.seq).slice(0, 20),
              inningsSummaries: evt.inningsSummaries || [],
            });
          }
          return;
        }

        if (evt.type === 'presence' && Number.isInteger(evt.onlineCount)) {
          setOnlineCount(evt.onlineCount);
          return;
        }

        if (evt.type === 'reaction' && evt.counts) {
          setReactions(evt.counts);
          return;
        }

        if (evt.type === 'insights' && evt.insights) {
          setInsights(evt.insights);
          return;
        }

        if (evt.type === 'ball') {
          setLoadError(null);
          setCachedAt(null);
          updateLastSeq(evt.seq);
          if (evt.scorecard) {
            setScorecard(evt.scorecard);
            setMatches((prev) =>
              prev.map((m) => (m.id === selectedMatchId ? { ...m, scorecard: evt.scorecard, status: evt.scorecard.status } : m))
            );
            saveOfflineScorecard(selectedMatchId, { scorecard: evt.scorecard, lastSeq: evt.seq });
          }
          if (evt.winProbability) {
            setInsights((prev) => ({ ...(prev || {}), winProbability: evt.winProbability }));
          }
          setBalls((prev) => {
            if (prev.some((b) => b.seq === evt.seq)) return prev;
            return [evt, ...prev].sort((a, b) => b.seq - a.seq).slice(0, 80);
          });
          return;
        }

        if (evt.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === evt.seq
                ? {
                    ...b,
                    commentary: evt.commentary,
                    commentaryStyles: evt.commentaryStyles || b.commentaryStyles,
                    commentarySource: evt.source,
                  }
                : b
            )
          );
          return;
        }

        if (evt.type === 'boundary') {
          flashCelebration({
            kind: evt.runs === 6 ? 'six' : 'four',
            seq: evt.seq,
            title: evt.runs === 6 ? 'MASSIVE SIX!' : 'CRISP FOUR!',
            detail: `${evt.batsman} off ${evt.bowler} • ${evt.score} (${evt.over})`,
          });
          return;
        }

        if (evt.type === 'wicket') {
          flashCelebration({
            kind: 'wicket',
            seq: evt.seq,
            title: 'WICKET!',
            detail: `${evt.batter} (${evt.dismissalType}) • ${evt.score} (${evt.over})`,
          });
          if (alertsRef.current) triggerWicketNotification(evt);
          return;
        }

        if (evt.type === 'chat' && evt.message) {
          setChatMessages((prev) => (prev.some((m) => m.id === evt.message.id) ? prev : [...prev, evt.message]));
          return;
        }

        if (evt.type === 'chat_deleted' && evt.msgId) {
          setChatMessages((prev) => prev.filter((m) => m.id !== evt.msgId));
          return;
        }

        if (evt.type === 'leaderboard' && Array.isArray(evt.leaderboard)) {
          setLeaderboard(evt.leaderboard);
          return;
        }

        if (evt.type === 'over_complete') {
          if (Array.isArray(evt.leaderboard)) setLeaderboard(evt.leaderboard);
          if (Array.isArray(evt.scoredPredictions) && evt.scoredPredictions.length > 0 && userRef.current) {
            api.getMyPredictions(selectedMatchId)
              .then((res) => {
                setMyPredictions(res.predictions || []);
                setPredStats(res.stats || null);
              })
              .catch(() => {});
          }
          return;
        }

        if (evt.type === 'innings_summary' && evt.summary) {
          setInningsSummaries((prev) => [
            evt.summary,
            ...prev.filter((s) => s.innings !== evt.summary.innings || s.cycle !== evt.summary.cycle),
          ]);
        }
      },
    });

    return () => socket.close();
  }, [selectedMatchId, updateLastSeq, flashCelebration]);

  const handleLogin = async (creds) => {
    const res = await api.login(creds);
    setAuthSession(res.token, res.user);
    setUser(res.user);
  };

  const handleSignup = async (payload) => {
    const res = await api.signup(payload);
    setAuthSession(res.token, res.user);
    setUser(res.user);
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    if (activeTab === 'admin') setActiveTab('predict');
    if (mobileTab === 'admin') setMobileTab('feed');
  };

  const handleToggleAlerts = async () => {
    if (alertsEnabled) {
      setAlertsEnabled(false);
      return;
    }
    const perm = await requestWicketAlertPermission();
    setAlertsEnabled(perm === 'granted');
  };

  const handleSubmitPrediction = async (payload) => {
    const res = await api.submitPrediction(selectedMatchId, payload);
    setMyPredictions((prev) => [res.prediction, ...prev]);
  };

  const handleSendChat = async (text) => {
    const res = await api.sendChat(selectedMatchId, text);
    setChatMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
  };

  const handleDeleteChat = async (msgId) => {
    await api.deleteChat(selectedMatchId, msgId);
    setChatMessages((prev) => prev.filter((m) => m.id !== msgId));
  };

  const handleReact = async (reactionKey) => {
    try {
      const res = await api.sendReaction(selectedMatchId, reactionKey, lastSeqRef.current || undefined);
      if (res.counts) setReactions(res.counts);
    } catch {
      // ignore transient network errors
    }
  };

  const handleAsk = (question) => api.askMatch(selectedMatchId, question);
  const handleSimulate = (payload) => api.simulate(selectedMatchId, payload);

  const isOfflineView = isBrowserOffline || wsStatus === 'offline';
  const showAdmin = user?.role === 'admin';

  const tabs = [
    { id: 'predict', label: 'Predict', icon: Target },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'ask', label: 'Ask AI', icon: Sparkles },
    { id: 'stats', label: 'Stats', icon: BarChart3 },
    { id: 'board', label: 'Board', icon: Trophy },
    ...(showAdmin ? [{ id: 'admin', label: 'Admin', icon: SlidersHorizontal }] : []),
  ];

  const renderTabContent = (tabId) => {
    if (tabId === 'predict') {
      return (
        <PredictionsPanel
          user={user}
          nextSlot={scorecard?.nextPredictionSlot}
          myPredictions={myPredictions}
          predStats={predStats}
          onSubmit={handleSubmitPrediction}
          onOpenAuth={() => setShowAuth(true)}
        />
      );
    }
    if (tabId === 'chat') {
      return (
        <ChatPanel
          user={user}
          onlineCount={onlineCount}
          messages={chatMessages}
          onSend={handleSendChat}
          onDelete={handleDeleteChat}
          onOpenAuth={() => setShowAuth(true)}
          onAskRedirect={(q) => {
            if (q) setPendingAskQuestion(q);
            setActiveTab('ask');
            setMobileTab('ask');
          }}
        />
      );
    }
    if (tabId === 'ask') {
      return (
        <AskPanel
          onAsk={handleAsk}
          initialQuestion={pendingAskQuestion}
          onInitialConsumed={() => setPendingAskQuestion('')}
        />
      );
    }
    if (tabId === 'stats') {
      return (
        <div className="panel-body">
          <MomentumChart
            momentum={insights?.momentum}
            timeline={insights?.timeline}
            currentInnings={scorecard?.innings || 1}
          />
        </div>
      );
    }
    if (tabId === 'board') {
      return <LeaderboardPanel leaderboard={leaderboard} currentUserId={user?.id} />;
    }
    if (tabId === 'admin' && showAdmin) {
      return <AdminPanel onSimulate={handleSimulate} />;
    }
    return null;
  };

  return (
    <div className="app-shell" id="top">
      <Header
        view={view}
        onChangeView={setView}
        wsStatus={isBrowserOffline ? 'offline' : wsStatus}
        onlineCount={onlineCount}
        user={user}
        onOpenAuth={() => setShowAuth(true)}
        onLogout={handleLogout}
        alertsEnabled={alertsEnabled}
        onToggleAlerts={handleToggleAlerts}
        onOpenScorecard={() => setShowScorecard(true)}
      />

      {/* Full-width animated celebration banner for FOUR, SIX, WICKET */}
      {celebration && (
        <div className={`celebration-banner ${celebration.kind}`} role="alert" aria-live="assertive">
          <span className="cel-title">{celebration.title}</span>
          <span className="cel-detail">{celebration.detail}</span>
        </div>
      )}

      <main className="main-container">
        {isOfflineView && scorecard && (
          <div className="offline-banner" role="status">
            <WifiOff size={15} aria-hidden="true" />
            <span>
              Connection interrupted — showing cached scorecard
              {cachedAt ? ` (${new Date(cachedAt).toLocaleTimeString()})` : ''}. Auto-reconnecting &amp; catching up from ball #{lastSeq}...
            </span>
          </div>
        )}

        {loadError && !scorecard && (
          <div className="feedback-msg error" role="alert">
            {loadError}
          </div>
        )}

        {view === 'home' ? (
          <HomeDashboard
            matches={matches}
            liveScorecard={selectedMatchId === 'demo' ? scorecard : null}
            insights={insights}
            leaderboard={leaderboard}
            onlineCount={onlineCount}
            onOpenMatch={(id, tab = 'feed') => {
              setSelectedMatchId(id);
              setView('match');
              if (tab === 'feed') {
                setMobileTab('feed');
              } else {
                setActiveTab(tab);
                setMobileTab(tab);
              }
            }}
            onSelectPlayer={openPlayerByName}
            onOpenScorecard={() => setShowScorecard(true)}
          />
        ) : (
          <>
            <Scoreboard
              match={selectedMatch}
              scorecard={scorecard}
              winProbability={insights?.winProbability}
              onlineCount={onlineCount}
              inningsSummaries={inningsSummaries}
              onOpenScorecard={() => setShowScorecard(true)}
              onSelectPlayer={openPlayerByName}
              lastSeq={lastSeq}
            />

            <div className="workspace-grid">
              <div
                className={mobileTab !== 'feed' ? 'mobile-only-hidden' : ''}
                style={{ display: mobileTab === 'feed' ? 'block' : undefined }}
              >
                <BallFeed
                  balls={balls}
                  reactions={reactions}
                  onReact={handleReact}
                  onSelectPlayer={openPlayerByName}
                />
              </div>

              <section
                className={`panel-card tools-panel-sticky ${mobileTab === 'feed' ? 'mobile-only-hidden' : ''}`}
                aria-label="Interactive match tools"
              >
                <div className="desktop-tabs" role="tablist" aria-label="Match centre panels">
                  {tabs.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === t.id}
                        className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveTab(t.id);
                          setMobileTab(t.id);
                        }}
                      >
                        <Icon size={14} aria-hidden="true" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mobile-only-hidden" style={{ display: mobileTab === 'feed' ? undefined : 'none', flexDirection: 'column' }}>
                  {renderTabContent(activeTab)}
                </div>
                {mobileTab !== 'feed' && renderTabContent(mobileTab)}
              </section>
            </div>
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation (shows ALL tabs including Leaderboard & Admin) */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${view === 'match' && mobileTab === 'feed' ? 'active' : ''}`}
          onClick={() => {
            setView('match');
            setMobileTab('feed');
          }}
        >
          <Radio size={17} aria-hidden="true" />
          <span>Feed</span>
        </button>
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              className={`mobile-nav-btn ${view === 'match' && mobileTab === t.id ? 'active' : ''}`}
              onClick={() => {
                setView('match');
                setMobileTab(t.id);
                setActiveTab(t.id);
              }}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{t.label === 'Ask AI' ? 'Ask' : t.label}</span>
            </button>
          );
        })}
      </nav>

      {showAuth && (
        <AuthModal onClose={() => setShowAuth(false)} onLogin={handleLogin} onSignup={handleSignup} />
      )}

      {showScorecard && (
        <ScorecardModal
          match={selectedMatch}
          scorecard={scorecard}
          isOffline={isOfflineView}
          cachedAt={cachedAt}
          onClose={() => setShowScorecard(false)}
        />
      )}

      {selectedPlayer && <PlayerModal player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />}
    </div>
  );
}

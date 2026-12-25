const TOKEN_KEY = 'krikbuzz_token';
const USER_KEY = 'krikbuzz_user';
const SCORECARD_CACHE_PREFIX = 'krikbuzz_offline_scorecard_';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession() {
  setAuthSession('', null);
}

export function saveOfflineScorecard(matchId, payload) {
  try {
    localStorage.setItem(
      `${SCORECARD_CACHE_PREFIX}${matchId}`,
      JSON.stringify({ ...payload, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore quota errors
  }
}

export function loadOfflineScorecard(matchId) {
  try {
    const raw = localStorage.getItem(`${SCORECARD_CACHE_PREFIX}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(path, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Network unavailable. Check your connection.', 0);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-json response
  }

  if (!res.ok) {
    const msg = data?.reason ? `${data.error || 'Request blocked'}: ${data.reason}` : data?.error || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),

  getMatches: () => request('/api/matches'),
  getMatch: (id) => request(`/api/matches/${encodeURIComponent(id)}`),
  getScorecard: (id) => request(`/api/matches/${encodeURIComponent(id)}/scorecard`),
  getInsights: (id) => request(`/api/matches/${encodeURIComponent(id)}/insights`),
  getBallsSince: (id, since = 0) => request(`/api/matches/${encodeURIComponent(id)}/balls?since=${encodeURIComponent(since)}`),

  getLeaderboard: (id) => request(`/api/matches/${encodeURIComponent(id)}/leaderboard`),
  getMyPredictions: (id) => request(`/api/matches/${encodeURIComponent(id)}/predictions/me`),
  submitPrediction: (id, payload) =>
    request(`/api/matches/${encodeURIComponent(id)}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getChat: (id, limit = 60) => request(`/api/matches/${encodeURIComponent(id)}/chat?limit=${limit}`),
  sendChat: (id, text) =>
    request(`/api/matches/${encodeURIComponent(id)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  deleteChat: (id, msgId) =>
    request(`/api/matches/${encodeURIComponent(id)}/chat/${encodeURIComponent(msgId)}`, {
      method: 'DELETE',
    }),
  getReactions: (id) => request(`/api/matches/${encodeURIComponent(id)}/reactions`),
  sendReaction: (id, reaction, seq) =>
    request(`/api/matches/${encodeURIComponent(id)}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ reaction, seq }),
    }),

  askMatch: (id, question) =>
    request(`/api/matches/${encodeURIComponent(id)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (id, payload = {}) =>
    request(`/api/matches/${encodeURIComponent(id)}/simulate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

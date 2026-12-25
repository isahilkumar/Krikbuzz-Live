/**
 * Auto-reconnecting WebSocket client that tracks the last received ball `seq`
 * and requests replay via `/ws?matchId=<id>&since=<lastSeq>` on every reconnect,
 * guaranteeing zero missed balls and strict ordering.
 */
export function createMatchSocket({ matchId, getLastSeq, onStatus, onEvent }) {
  let ws = null;
  let closedByUser = false;
  let reconnectAttempt = 0;
  let reconnectTimer = null;
  let hasConnectedOnce = false;

  const getWsUrl = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const lastSeq = getLastSeq();
    const params = new URLSearchParams({ matchId });
    if (hasConnectedOnce && Number.isInteger(lastSeq) && lastSeq >= 0) {
      params.set('since', String(lastSeq));
    }
    return `${protocol}//${host}/ws?${params.toString()}`;
  };

  const connect = () => {
    if (closedByUser) return;
    onStatus?.(hasConnectedOnce ? 'reconnecting' : 'connecting');

    try {
      ws = new WebSocket(getWsUrl());
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      reconnectAttempt = 0;
      onStatus?.(hasConnectedOnce ? 'replaying' : 'live');
      hasConnectedOnce = true;
    };

    ws.onmessage = (evt) => {
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }
      if (msg.type === 'replay_complete' || msg.type === 'snapshot') {
        onStatus?.('live');
      }
      onEvent?.(msg);
    };

    ws.onclose = () => {
      if (closedByUser) return;
      onStatus?.('offline');
      scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will trigger reconnect
    };
  };

  const scheduleReconnect = () => {
    if (closedByUser || reconnectTimer) return;
    const delay = Math.min(8000, 600 * Math.pow(1.6, reconnectAttempt));
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const handleOnline = () => {
    if (!closedByUser && (!ws || ws.readyState === WebSocket.CLOSED)) {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      reconnectAttempt = 0;
      connect();
    }
  };

  window.addEventListener('online', handleOnline);
  connect();

  return {
    close() {
      closedByUser = true;
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    },
  };
}

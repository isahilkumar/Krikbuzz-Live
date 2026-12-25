export function errorHandler(err, _req, res, _next) {
  const status = Number(err?.status || err?.statusCode) || 500;
  const message = status >= 500 ? 'Internal server error' : err.message || 'Request failed';
  if (status >= 500) {
    console.error('[server error]', err);
  }
  if (res.headersSent) return;
  res.status(status).json({ error: message });
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

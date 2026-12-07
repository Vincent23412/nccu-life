export function notFoundHandler(_req, res) {
  res.status(404).json({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'API route not found' } });
}

export function errorHandler(error, _req, res, _next) {
  const status = error.status || 500;
  const code = error.code || 'INTERNAL_ERROR';
  if (status >= 500) console.error('Request failed:', { code, message: error.message });
  res.status(status).json({ success: false, error: { code, message: status >= 500 ? 'Internal server error' : error.message } });
}

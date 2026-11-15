export function parseApiRequest(req) {
  const url = new URL(req.url, 'http://localhost');
  const forwarded = url.searchParams.get('__path');
  const path = forwarded !== null ? forwarded : url.pathname;
  const parts = path.split('/').filter(Boolean);

  return {
    url,
    segments: parts[0] === 'api' ? parts.slice(1) : parts,
    method: (req.method || 'GET').toUpperCase(),
  };
}

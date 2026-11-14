// Lokalni razvojni strežnik za API (npm run dev:api).
// V produkciji (Vercel) namesto tega teče api/[...path].js.
import http from 'node:http';
import { existsSync } from 'node:fs';
import { handleApi } from '../api/handle.js';

// Node ne naloži samodejno lokalnih env datotek, kot to naredi Vite.
for (const envFile of ['.env.local', '.env']) {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

const PORT = Number(process.env.PORT || 8787);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res);
    return;
  }
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: 'Ni najdeno.' }));
});

server.listen(PORT, () => {
  console.log(`API strežnik posluša na http://localhost:${PORT}`);
});

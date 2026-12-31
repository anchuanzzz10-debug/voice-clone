// Local / self-hosted entry point. Vercel uses api/index.ts directly.
import path from 'node:path';
import express from 'express';
import api from './api/index.js';

const PORT = Number(process.env.PORT) || 3000;
const server = express();
server.use((req, res, next) => (req.path.startsWith('/api') ? api(req, res, next) : next()));

if (process.env.NODE_ENV === 'production') {
  const dist = path.join(process.cwd(), 'dist');
  server.use(express.static(dist));
  server.get(/.*/, (_req, res) => {
    res.sendFile(path.join(dist, 'index.html'));
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  server.use(vite.middlewares);
}

server.listen(PORT, () => {
  console.log(`Swara Studio listening on http://localhost:${PORT}`);
});

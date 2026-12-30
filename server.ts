import { createServer as createViteServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import express from 'express';
import { readFile } from 'node:fs/promises';
import { app, expirePendingOrders, productionCsp } from './app.js';
import path from 'path';
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const development = process.env.NODE_ENV !== 'production';
  const server = createServer(app);
  if (development) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    const refreshHash = createHash('sha256').update(react.preambleCode.replace('__BASE__', '/')).digest('base64');
    app.set('contentSecurityPolicy', productionCsp
      .replace("script-src 'self'", `script-src 'self' 'sha256-${refreshHash}'`)
      .replace("connect-src 'self'", `connect-src 'self' ws://localhost:${PORT} ws://127.0.0.1:${PORT}`)
      .replace('; upgrade-insecure-requests', ''));
    app.set('seoDevTemplate', async (url: string) => vite.transformIndexHtml(url, await readFile('index.html', 'utf8')));
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, development ? '127.0.0.1' : '0.0.0.0', () => {
    console.log(`Server NakulaGarage berjalan di http://localhost:${PORT}`);
    setInterval(() => {
      expirePendingOrders().catch(error => console.error('Gagal memeriksa batas bayar:', error));
    }, 60_000).unref();
  });
}

startServer();

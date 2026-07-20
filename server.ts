import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import apiRouter from './src/routes/api.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware to parse JSON request bodies
  app.use(express.json());

  // Mount API endpoints first
  app.use('/api', apiRouter);

  // Health check endpoint
  app.get('/api-health', (req, res) => {
    res.json({ status: 'ok', time: new Date() });
  });

  // Setup Vite Dev server or Serve static files in production
  if (process.env.NODE_ENV !== 'production') {
    console.log('Running in DEVELOPMENT mode. Mounting Vite Dev middleware...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log('Running in PRODUCTION mode. Serving pre-compiled static files...');
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Ready! Bound to host 0.0.0.0 on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[SERVER] Failed to start server:', err);
});

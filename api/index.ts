import express from 'express';
import apiRouter from '../src/routes/api.ts';

const app = express();

// Parse JSON request bodies
app.use(express.json());

// Mount API endpoints
app.use('/api', apiRouter);

// Health check endpoint
app.get('/api-health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// Export the Express app for Vercel Serverless Functions
export default app;

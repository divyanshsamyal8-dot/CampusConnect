
  import express from 'express';
  import cors from 'cors';
  import { config } from './config/config.js';
  import apiRouter from './routes/index.js';
  import { logger } from './middleware/logger.js';
  import { errorHandler } from './middleware/errorHandler.js';
  import { pool } from './config/db.js';

  const app = express();

  // Middleware
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());
  app.use(logger);

  // Mount API routes
  app.use('/api', apiRouter);

  // Fallback route
  app.use('*', (req, res) => {
    res.status(404).json({
      success: false,
      message: `API endpoint '${req.originalUrl}' not found. Visit /api/health for system status.`,
    });
  });

  // Error handler
  app.use(errorHandler);

  // Test database connection and start server
  if (!process.env.VERCEL) {
    const startServer = async () => {
      try {
        await pool.query('SELECT NOW()');
        console.log('Connected to Supabase PostgreSQL!');

        app.listen(config.port, '0.0.0.0', () => {
          console.log(`Campus Connect API running on port ${config.port}`);
        });
      } catch (error) {
        console.error('Database connection failed:', error.message);
        process.exit(1);
      }
    };

    startServer();
  }

  export default app;

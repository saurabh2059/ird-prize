import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config, isProd } from './config.js';
import { helmetOptions, enforceHttps } from './middleware/security.js';
import { checkRouter } from './routes/check.js';
import { drawsRouter } from './routes/draws.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const app = express();

  // Trust the first proxy so rate limiting and HTTPS detection see real clients.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(enforceHttps);
  app.use(helmet(helmetOptions));
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true); // curl / same-origin
        if (config.corsOrigins.includes(origin)) return cb(null, true);
        const err = new Error('Origin not allowed by CORS.');
        err.status = 403;
        return cb(err);
      },
      methods: ['GET', 'POST'],
      maxAge: 600,
    })
  );
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api', checkRouter);
  app.use('/api', drawsRouter);
  app.use('/api', adminRouter);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[api]', err);
    res.status(status).json({
      error: isProd && status >= 500 ? 'Internal server error.' : err.message,
    });
  });

  return app;
}

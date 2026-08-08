import mongoose from 'mongoose';
import cron from 'node-cron';
import { config, isProd } from './config.js';
import { createApp } from './app.js';
import { runScrapeWithRetry } from './services/scraper.js';

async function main() {
  if (isProd && !config.adminToken) {
    console.warn('[startup] ADMIN_TOKEN is not set - /api/admin/rescrape will refuse requests.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10_000 });
  console.log('[startup] MongoDB connected');

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[startup] API listening on :${config.port} (${config.env})`);
  });

  let task = null;
  if (config.scrape.enableCron) {
    // The government publishes roughly on BS 1 and 16, but not at a fixed hour,
    // so we poll a couple of times a day and rely on idempotent upserts.
    task = cron.schedule(
      config.scrape.cron,
      () => {
        runScrapeWithRetry({ trigger: 'cron' }).catch((err) =>
          console.error(`[cron] scrape failed after retries: ${err.message}`)
        );
      },
      { timezone: config.scrape.timezone }
    );
    console.log(`[startup] Scrape cron enabled: "${config.scrape.cron}" (${config.scrape.timezone})`);
  }

  const shutdown = async (signal) => {
    console.log(`[shutdown] ${signal} received`);
    task?.stop();
    server.close();
    await mongoose.connection.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[startup] fatal:', err);
  process.exit(1);
});

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { config } from '../config.js';
import { runScrape } from '../services/scraper.js';

// Dev/demo convenience: boots the API against a throwaway in-memory MongoDB and
// performs one real scrape, so the app can be exercised without installing Mongo.
// Not for production - data disappears when the process exits.

const mongod = await MongoMemoryServer.create();
mongoose.set('strictQuery', true);
await mongoose.connect(mongod.getUri('ird_prize_checker'));
console.log('[dev] in-memory MongoDB ready');

try {
  const result = await runScrape({ trigger: 'manual' });
  console.log('[dev] initial scrape:', JSON.stringify(result));
} catch (err) {
  console.error('[dev] initial scrape failed:', err.message);
}

const app = createApp();
const server = app.listen(config.port, () =>
  console.log(`[dev] API listening on http://127.0.0.1:${config.port}`)
);

const shutdown = async () => {
  server.close();
  await mongoose.connection.close();
  await mongod.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

import mongoose from 'mongoose';
import { config } from '../config.js';
import { runScrape } from '../services/scraper.js';

// One-shot scrape: `npm run scrape`
mongoose.set('strictQuery', true);
await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10_000 });

try {
  const result = await runScrape({ trigger: 'manual' });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status === 'failure' ? 1 : 0;
} catch (err) {
  console.error('Scrape failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.connection.close();
}

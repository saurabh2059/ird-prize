import mongoose from 'mongoose';

export const SCRAPE_STATUSES = ['success', 'failure', 'no_new_data'];

const scrapeLogSchema = new mongoose.Schema(
  {
    runAt: { type: Date, required: true, default: Date.now, index: true },
    status: { type: String, enum: SCRAPE_STATUSES, required: true },
    winnersFound: { type: Number, default: 0 },
    drawsFound: { type: Number, default: 0 },
    strategy: { type: String, default: 'json-api' },
    durationMs: { type: Number, default: 0 },
    trigger: { type: String, default: 'cron' },
    errorMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ScrapeLog = mongoose.model('ScrapeLog', scrapeLogSchema);

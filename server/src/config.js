import dotenv from 'dotenv';

dotenv.config();

const bool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const int = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: int(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ird_prize_checker',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  adminToken: process.env.ADMIN_TOKEN || '',
  ird: {
    baseUrl: (process.env.IRD_BASE_URL || 'https://prize.ird.gov.np').replace(/\/+$/, ''),
    userAgent:
      process.env.IRD_USER_AGENT ||
      'IRD-Prize-Checker/1.0 (independent community tool)',
  },
  scrape: {
    enableCron: bool(process.env.ENABLE_CRON, true),
    cron: process.env.SCRAPE_CRON || '30 11,17 * * *',
    timezone: process.env.SCRAPE_TZ || 'Asia/Kathmandu',
    cooldownSeconds: int(process.env.RESCRAPE_COOLDOWN_SECONDS, 900),
    enablePlaywrightFallback: bool(process.env.ENABLE_PLAYWRIGHT_FALLBACK, false),
  },
  limits: {
    maxCouponsPerRequest: 100,
  },
};

export const isProd = config.env === 'production';

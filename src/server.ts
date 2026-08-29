import { loadConfig } from './config.js';
import { createRedisClient } from './redis.js';
import { createSmtpMailer } from './mailer.js';
import { OtpService } from './otp-service.js';
import { createApp } from './app.js';

const config = loadConfig();
const redis = createRedisClient(config.REDIS_URL);
await redis.connect();

const mailer = createSmtpMailer(config);
const otpService = new OtpService({ redis, mailer, hmacSecret: config.OTP_HMAC_SECRET });
const app = createApp({ otpService, redis });
const server = app.listen(config.PORT, () => {
  console.log(`Aplicación disponible en http://localhost:${config.PORT}`);
});

async function shutdown(): Promise<void> {
  server.close(() => {
    void (async () => {
      if (redis.isOpen) await redis.quit();
      process.exit(0);
    })();
  });
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

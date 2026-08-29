import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { GENERIC_VALIDATION_FAILURE, OTP_TTL_SECONDS } from '../src/constants.js';
import { OtpService } from '../src/otp-service.js';
import type { RedisClient } from '../src/redis.js';
import { MemoryMailer, testRedis } from './helpers.js';

let redis: RedisClient;

beforeAll(async () => {
  redis = await testRedis();
});

afterAll(async () => {
  if (redis?.isOpen) await redis.quit();
});

describe('expiración real administrada por Redis', () => {
  it('rechaza el OTP y confirma que la clave desapareció después de más de 60 segundos', async () => {
    const mailer = new MemoryMailer();
    const service = new OtpService({
      redis,
      mailer,
      hmacSecret: 'expiry-test-secret-with-at-least-thirty-two-characters',
    });
    const app = createApp({ otpService: service, redis });
    const email = 'expira@example.com';

    expect((await request(app).post('/api/otp/request').send({ email })).status).toBe(202);
    expect(await redis.ttl(service.otpKey(email))).toBeGreaterThanOrEqual(58);

    await new Promise((resolve) => setTimeout(resolve, (OTP_TTL_SECONDS + 1) * 1000));

    expect(await redis.exists(service.otpKey(email))).toBe(0);
    const response = await request(app).post('/api/otp/validate').send({ email, otp: mailer.lastOtp() });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: GENERIC_VALIDATION_FAILURE });
  }, 70_000);
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { GENERIC_VALIDATION_FAILURE, OTP_TTL_SECONDS } from '../src/constants.js';
import { OtpService } from '../src/otp-service.js';
import type { RedisClient } from '../src/redis.js';
import { MemoryMailer, testRedis } from './helpers.js';

const secret = 'test-secret-with-more-than-thirty-two-characters';
let redis: RedisClient;
let mailer: MemoryMailer;
let service: OtpService;

beforeAll(async () => {
  redis = await testRedis();
});

beforeEach(async () => {
  await redis.flushDb();
  mailer = new MemoryMailer();
  service = new OtpService({ redis, mailer, hmacSecret: secret });
});

afterAll(async () => {
  if (redis?.isOpen) await redis.quit();
});

function api() {
  return request(createApp({ otpService: service, redis }));
}

describe('flujo OTP con Redis', () => {
  it('solicita un OTP sin exponerlo en la respuesta y crea un TTL cercano a 60 segundos', async () => {
    const response = await api().post('/api/otp/request').send({ email: 'Alumno@Example.com ' });

    expect(response.status).toBe(202);
    expect(response.body.expiresInSeconds).toBe(OTP_TTL_SECONDS);
    expect(JSON.stringify(response.body)).not.toContain(mailer.lastOtp());
    expect(response.headers['cache-control']).toContain('no-store');

    const key = service.otpKey('alumno@example.com');
    const ttl = await redis.ttl(key);
    const stored = await redis.get(key);
    expect(ttl).toBeGreaterThanOrEqual(58);
    expect(ttl).toBeLessThanOrEqual(60);
    expect(stored).toMatch(/^[a-f0-9]{64}$/);
    expect(stored).not.toBe(mailer.lastOtp());
  });

  it('valida el OTP correcto y elimina la clave inmediatamente', async () => {
    const email = 'correcto@example.com';
    await api().post('/api/otp/request').send({ email });
    const response = await api().post('/api/otp/validate').send({ email, otp: mailer.lastOtp() });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Código validado correctamente.');
    expect(await redis.exists(service.otpKey(email))).toBe(0);
  });

  it('responde igual para OTP incorrecto, inexistente y reutilizado', async () => {
    const wrongEmail = 'incorrecto@example.com';
    await api().post('/api/otp/request').send({ email: wrongEmail });
    const wrong = await api().post('/api/otp/validate').send({ email: wrongEmail, otp: '999999' });

    const missing = await api().post('/api/otp/validate').send({ email: 'noexiste@example.com', otp: '123456' });

    const usedEmail = 'usado@example.com';
    await api().post('/api/otp/request').send({ email: usedEmail });
    const usedOtp = mailer.lastOtp();
    await api().post('/api/otp/validate').send({ email: usedEmail, otp: usedOtp });
    const reused = await api().post('/api/otp/validate').send({ email: usedEmail, otp: usedOtp });

    for (const response of [wrong, missing, reused]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({ message: GENERIC_VALIDATION_FAILURE });
    }
  });

  it('un OTP nuevo sustituye al anterior', async () => {
    const email = 'reemplazo@example.com';
    await api().post('/api/otp/request').send({ email });
    const firstOtp = mailer.lastOtp();
    await api().post('/api/otp/request').send({ email });
    const secondOtp = mailer.lastOtp();

    expect(secondOtp).not.toBe(firstOtp);
    expect((await api().post('/api/otp/validate').send({ email, otp: firstOtp })).status).toBe(401);
    expect((await api().post('/api/otp/validate').send({ email, otp: secondOtp })).status).toBe(200);
  });

  it('solo permite un éxito ante dos validaciones simultáneas', async () => {
    const email = 'concurrencia@example.com';
    await api().post('/api/otp/request').send({ email });
    const otp = mailer.lastOtp();

    const [first, second] = await Promise.all([
      api().post('/api/otp/validate').send({ email, otp }),
      api().post('/api/otp/validate').send({ email, otp }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 401]);
    expect(await redis.exists(service.otpKey(email))).toBe(0);
  });

  it('valida entradas y mantiene genérico el fallo del OTP', async () => {
    const invalidEmail = await api().post('/api/otp/request').send({ email: 'sin-arroba' });
    const invalidOtp = await api().post('/api/otp/validate').send({ email: 'a@example.com', otp: '12ab' });
    const missingOtp = await api().post('/api/otp/validate').send({ email: 'a@example.com' });

    expect(invalidEmail.status).toBe(400);
    expect(invalidOtp.status).toBe(401);
    expect(missingOtp.status).toBe(401);
    expect(invalidOtp.body).toEqual({ message: GENERIC_VALIDATION_FAILURE });
    expect(missingOtp.body).toEqual({ message: GENERIC_VALIDATION_FAILURE });
  });
});

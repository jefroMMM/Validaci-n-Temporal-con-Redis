import { createRedisClient } from '../src/redis.js';
import { OtpService } from '../src/otp-service.js';
import type { OtpMailer } from '../src/mailer.js';

let capturedOtp = '';
const mailer: OtpMailer = {
  async sendOtp(_email, otp) {
    capturedOtp = otp;
  },
};

const redis = createRedisClient(process.env.REDIS_URL ?? 'redis://localhost:6379');
await redis.connect();

try {
  const service = new OtpService({
    redis,
    mailer,
    hmacSecret: process.env.OTP_HMAC_SECRET ?? 'evidence-secret-with-at-least-thirty-two-characters',
  });
  const email = 'concurrencia.evidencia@example.com';
  await service.requestOtp(email);
  const key = service.otpKey(email);
  const before = await redis.exists(key);

  const results = await Promise.all([
    service.validateOtp(email, capturedOtp),
    service.validateOtp(email, capturedOtp),
  ]);
  const after = await redis.exists(key);

  console.log('PRUEBA REAL DE CONCURRENCIA - MISMO OTP');
  console.log(`Clave existente antes: ${before === 1 ? 'SI' : 'NO'}`);
  console.log(`Validación simultánea A: ${results[0] ? 'ÉXITO' : 'RECHAZADA'}`);
  console.log(`Validación simultánea B: ${results[1] ? 'ÉXITO' : 'RECHAZADA'}`);
  console.log(`Total de éxitos: ${results.filter(Boolean).length} (esperado: 1)`);
  console.log(`Clave existente después: ${after === 1 ? 'SI' : 'NO'} (esperado: NO)`);

  if (results.filter(Boolean).length !== 1 || after !== 0) process.exitCode = 1;
} finally {
  await redis.quit();
}

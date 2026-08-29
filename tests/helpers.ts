import { createRedisClient, type RedisClient } from '../src/redis.js';
import type { OtpMailer } from '../src/mailer.js';

export class MemoryMailer implements OtpMailer {
  readonly messages: Array<{ email: string; otp: string }> = [];

  async sendOtp(email: string, otp: string): Promise<void> {
    this.messages.push({ email, otp });
  }

  lastOtp(): string {
    const message = this.messages.at(-1);
    if (!message) throw new Error('No se ha enviado ningún OTP');
    return message.otp;
  }
}

export async function testRedis(): Promise<RedisClient> {
  const client = createRedisClient(process.env.REDIS_URL ?? 'redis://localhost:6379');
  await client.connect();
  await client.flushDb();
  return client;
}

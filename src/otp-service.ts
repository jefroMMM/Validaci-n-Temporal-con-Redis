import type { RedisClient } from './redis.js';
import type { OtpMailer } from './mailer.js';
import { OTP_KEY_PREFIX, OTP_TTL_SECONDS, RATE_KEY_PREFIX } from './constants.js';
import { generateOtp, opaqueIdentifier, otpDigest } from './crypto.js';

const COMPARE_AND_DELETE_SCRIPT = `
local stored = redis.call('GET', KEYS[1])
if not stored then
  return 0
end
if stored == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 1
end
return 0
`;

const INCREMENT_WITH_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return current
`;

export interface OtpServiceOptions {
  redis: RedisClient;
  mailer: OtpMailer;
  hmacSecret: string;
}

export class OtpService {
  constructor(private readonly options: OtpServiceOptions) {}

  otpKey(email: string): string {
    const id = opaqueIdentifier(this.options.hmacSecret, 'email', email);
    return `${OTP_KEY_PREFIX}${id}`;
  }

  async requestOtp(email: string): Promise<void> {
    const otp = generateOtp();
    const digest = otpDigest(this.options.hmacSecret, email, otp);
    const key = this.otpKey(email);

    await this.options.redis.set(key, digest, { EX: OTP_TTL_SECONDS });

    try {
      await this.options.mailer.sendOtp(email, otp);
    } catch (error) {
      await this.compareAndDelete(key, digest).catch(() => undefined);
      throw error;
    }
  }

  async validateOtp(email: string, otp: string): Promise<boolean> {
    const digest = otpDigest(this.options.hmacSecret, email, otp);
    return this.compareAndDelete(this.otpKey(email), digest);
  }

  async consumeRateLimit(
    category: 'request-email' | 'request-ip' | 'verify-email' | 'verify-ip',
    identifier: string,
    maximum: number,
    windowSeconds: number,
  ): Promise<boolean> {
    const id = opaqueIdentifier(this.options.hmacSecret, category, identifier);
    const key = `${RATE_KEY_PREFIX}${category}:${id}`;
    const result = await this.options.redis.eval(INCREMENT_WITH_WINDOW_SCRIPT, {
      keys: [key],
      arguments: [String(windowSeconds)],
    });
    return Number(result) <= maximum;
  }

  private async compareAndDelete(key: string, expectedDigest: string): Promise<boolean> {
    const result = await this.options.redis.eval(COMPARE_AND_DELETE_SCRIPT, {
      keys: [key],
      arguments: [expectedDigest],
    });
    return Number(result) === 1;
  }
}

import { createHmac, randomInt } from 'node:crypto';
import { OTP_LENGTH } from './constants.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateOtp(): string {
  const upperBound = 10 ** OTP_LENGTH;
  return randomInt(0, upperBound).toString().padStart(OTP_LENGTH, '0');
}

export function opaqueIdentifier(secret: string, namespace: string, value: string): string {
  return createHmac('sha256', secret)
    .update(`${namespace}\0${value}`)
    .digest('hex');
}

export function otpDigest(secret: string, normalizedEmail: string, otp: string): string {
  return createHmac('sha256', secret)
    .update(`otp\0${normalizedEmail}\0${otp}`)
    .digest('hex');
}

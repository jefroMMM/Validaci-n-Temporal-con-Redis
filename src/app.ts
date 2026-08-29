import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { z } from 'zod';
import {
  GENERIC_VALIDATION_FAILURE,
  OTP_LENGTH,
  OTP_TTL_SECONDS,
  REQUEST_ACCEPTED,
  VALIDATION_SUCCESS,
} from './constants.js';
import { normalizeEmail } from './crypto.js';
import type { RedisClient } from './redis.js';
import { OtpService } from './otp-service.js';

const emailSchema = z.string().trim().min(1).max(254).email();
const otpSchema = z.string().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`));

interface AppDependencies {
  otpService: OtpService;
  redis: RedisClient;
  publicDirectory?: string;
}

function clientAddress(request: Request): string {
  return request.ip || request.socket.remoteAddress || 'unknown';
}

function noStore(response: Response): void {
  response.setHeader('Cache-Control', 'no-store, max-age=0');
  response.setHeader('Pragma', 'no-cache');
}

function validationFailure(response: Response): void {
  noStore(response);
  response.status(401).json({ message: GENERIC_VALIDATION_FAILURE });
}

export function createApp(dependencies: AppDependencies) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
      },
    },
  }));
  app.use(express.json({ limit: '10kb', strict: true }));

  app.get('/api/health', async (_request, response) => {
    noStore(response);
    try {
      const pong = await dependencies.redis.ping();
      response.status(pong === 'PONG' ? 200 : 503).json({ status: pong === 'PONG' ? 'ok' : 'unavailable' });
    } catch {
      response.status(503).json({ status: 'unavailable' });
    }
  });

  app.post('/api/otp/request', async (request, response) => {
    noStore(response);
    const parsed = z.object({ email: emailSchema }).safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: 'Ingresa un correo electrónico válido.' });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    try {
      const [emailAllowed, ipAllowed] = await Promise.all([
        dependencies.otpService.consumeRateLimit('request-email', email, 5, 15 * 60),
        dependencies.otpService.consumeRateLimit('request-ip', clientAddress(request), 20, 15 * 60),
      ]);
      if (!emailAllowed || !ipAllowed) {
        response.setHeader('Retry-After', '900');
        response.status(429).json({ message: 'Demasiadas solicitudes. Espera antes de intentarlo nuevamente.' });
        return;
      }

      await dependencies.otpService.requestOtp(email);
      response.status(202).json({ message: REQUEST_ACCEPTED, expiresInSeconds: OTP_TTL_SECONDS });
    } catch {
      response.status(503).json({ message: 'No fue posible procesar la solicitud en este momento.' });
    }
  });

  app.post('/api/otp/validate', async (request, response) => {
    const parsed = z.object({ email: emailSchema, otp: otpSchema }).safeParse(request.body);
    if (!parsed.success) {
      validationFailure(response);
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    try {
      const [emailAllowed, ipAllowed] = await Promise.all([
        dependencies.otpService.consumeRateLimit('verify-email', email, 10, 5 * 60),
        dependencies.otpService.consumeRateLimit('verify-ip', clientAddress(request), 40, 5 * 60),
      ]);
      if (!emailAllowed || !ipAllowed) {
        validationFailure(response);
        return;
      }

      if (!(await dependencies.otpService.validateOtp(email, parsed.data.otp))) {
        validationFailure(response);
        return;
      }

      noStore(response);
      response.status(200).json({ message: VALIDATION_SUCCESS });
    } catch {
      response.status(503).json({ message: 'No fue posible procesar la solicitud en este momento.' });
    }
  });

  const publicDirectory = dependencies.publicDirectory ?? path.join(process.cwd(), 'public');
  app.use(express.static(publicDirectory, { extensions: ['html'], maxAge: 0 }));

  app.use((_request, response) => {
    response.status(404).json({ message: 'Recurso no encontrado.' });
  });

  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    void next;
    noStore(response);
    if (error instanceof SyntaxError) {
      response.status(400).json({ message: 'Solicitud inválida.' });
      return;
    }
    response.status(500).json({ message: 'Ocurrió un error inesperado.' });
  });

  return app;
}

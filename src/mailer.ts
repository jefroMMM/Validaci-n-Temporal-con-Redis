import nodemailer from 'nodemailer';
import type { AppConfig } from './config.js';

export interface OtpMailer {
  sendOtp(email: string, otp: string): Promise<void>;
}

export function createSmtpMailer(config: AppConfig): OtpMailer {
  const transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    pool: true,
    maxConnections: 3,
  });

  return {
    async sendOtp(email, otp) {
      await transporter.sendMail({
        from: config.SMTP_FROM,
        to: email,
        subject: 'Tu código de verificación',
        text: `Tu código de verificación es ${otp}. Caduca en 60 segundos. Si no lo solicitaste, ignora este mensaje.`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#172033">
            <p style="color:#536079;margin:0 0 8px">VALIDACIÓN TEMPORAL</p>
            <h1 style="font-size:24px;margin:0 0 18px">Tu código de verificación</h1>
            <div style="font-size:34px;letter-spacing:9px;font-weight:700;background:#f2f5ff;border:1px solid #d9e0ff;border-radius:12px;padding:18px;text-align:center">${otp}</div>
            <p style="line-height:1.55">Este código caduca en <strong>60 segundos</strong> y solo puede utilizarse una vez.</p>
            <p style="font-size:13px;color:#68738a">Si no solicitaste este código, ignora el mensaje.</p>
          </div>`,
      });
    },
  };
}

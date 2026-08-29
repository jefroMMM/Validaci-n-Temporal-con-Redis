import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GENERIC_VALIDATION_FAILURE, OTP_TTL_SECONDS } from '../src/constants.js';
import type { OtpMailer } from '../src/mailer.js';
import { OtpService } from '../src/otp-service.js';
import { createRedisClient } from '../src/redis.js';

const outputDirectory = path.join(process.cwd(), 'docs', 'evidencias', 'resultados');
await mkdir(outputDirectory, { recursive: true });

function escapeHtml(value: string | number | boolean): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function page(title: string, subtitle: string, rows: Array<[string, string | number | boolean, 'ok' | 'info' | 'fail']>): string {
  const renderedRows = rows.map(([label, value, status]) => `
    <div class="row">
      <div><span class="prompt">redis&gt;</span> ${escapeHtml(label)}</div>
      <div class="value ${status}">${escapeHtml(value)}</div>
    </div>`).join('');

  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <title>${escapeHtml(title)}</title><style>
    *{box-sizing:border-box}body{margin:0;min-height:100vh;background:#0b1020;color:#e7eaf1;font-family:Inter,Segoe UI,Arial,sans-serif;display:grid;place-items:center;padding:42px}
    .wrap{width:min(1080px,100%)}.eyebrow{color:#78849c;font-size:12px;letter-spacing:.18em;font-weight:700}.head{display:flex;justify-content:space-between;align-items:end;margin:0 0 22px}
    h1{font-size:34px;margin:8px 0 0;letter-spacing:-.03em}.badge{font-size:12px;color:#8ee6b4;background:#113426;border:1px solid #1c5a3e;padding:8px 12px;border-radius:999px}
    .terminal{background:#121a2d;border:1px solid #29334a;border-radius:18px;box-shadow:0 30px 70px #02040b99;overflow:hidden}.bar{height:46px;background:#192237;border-bottom:1px solid #29334a;display:flex;align-items:center;gap:8px;padding:0 18px}.dot{width:11px;height:11px;border-radius:50%;background:#ff6b6b}.dot:nth-child(2){background:#ffd166}.dot:nth-child(3){background:#5dd39e}.bar span:last-child{margin-left:12px;color:#8995ad;font:12px Consolas,monospace}
    .content{padding:28px 30px;font:16px/1.55 Consolas,'Courier New',monospace}.row{padding:14px 0;border-bottom:1px solid #222c42}.row:last-child{border:0}.prompt{color:#db4b59}.value{padding:8px 0 0 78px;word-break:break-all}.ok{color:#68e09d}.info{color:#8fc7ff}.fail{color:#ff8290}.foot{color:#7f8aa1;font-size:12px;margin-top:17px;display:flex;justify-content:space-between}
  </style></head><body><div class="wrap"><div class="head"><div><div class="eyebrow">EVIDENCIA FUNCIONAL EJECUTADA</div><h1>${escapeHtml(title)}</h1></div><div class="badge">● Redis conectado</div></div><div class="terminal"><div class="bar"><i class="dot"></i><i class="dot"></i><i class="dot"></i><span>${escapeHtml(subtitle)}</span></div><div class="content">${renderedRows}</div></div><div class="foot"><span>Generado por una ejecución real, no por datos simulados.</span><span>${escapeHtml(new Date().toISOString())}</span></div></div></body></html>`;
}

async function save(name: string, html: string): Promise<void> {
  await writeFile(path.join(outputDirectory, name), html, 'utf8');
}

let lastOtp = '';
const mailer: OtpMailer = {
  async sendOtp(_email, otp) {
    lastOtp = otp;
  },
};

const redis = createRedisClient(process.env.REDIS_URL ?? 'redis://localhost:6379');
await redis.connect();

try {
  await redis.flushDb();
  const runId = randomUUID();
  const service = new OtpService({
    redis,
    mailer,
    hmacSecret: process.env.OTP_HMAC_SECRET ?? 'functional-evidence-secret-with-thirty-two-characters',
  });

  const ttlEmail = 'redis.evidence@example.com';
  await service.requestOtp(ttlEmail);
  const key = service.otpKey(ttlEmail);
  const exists = await redis.exists(key);
  const stored = await redis.get(key);
  const pttl = await redis.pTTL(key);

  await save('03-clave-redis-existente.html', page(
    'Clave temporal existente en Redis',
    `ejecución ${runId}`,
    [
      ['KEY', key, 'info'],
      ['EXISTS <key>', exists === 1 ? '1  — clave encontrada' : '0  — clave ausente', exists === 1 ? 'ok' : 'fail'],
      ['TYPE <key>', stored?.match(/^[a-f0-9]{64}$/) ? 'string — HMAC SHA-256 de 64 caracteres' : 'valor inesperado', stored?.match(/^[a-f0-9]{64}$/) ? 'ok' : 'fail'],
      ['OTP en texto plano', stored === lastOtp ? 'ERROR: almacenado en claro' : 'NO — solo se almacena el HMAC', stored === lastOtp ? 'fail' : 'ok'],
    ],
  ));

  await save('04-ttl-redis.html', page(
    'TTL real cercano a 60 segundos',
    `ejecución ${runId}`,
    [
      ['TTL configurado por backend', `${OTP_TTL_SECONDS} segundos`, 'info'],
      ['PTTL <key>', `${pttl} milisegundos`, pttl >= 58_000 && pttl <= 60_000 ? 'ok' : 'fail'],
      ['Administrado por', 'Redis mediante SET ... EX 60', 'ok'],
      ['Dependencia del contador web', 'NINGUNA — el frontend solo informa', 'ok'],
    ],
  ));

  const concurrencyEmail = 'concurrency.evidence@example.com';
  await service.requestOtp(concurrencyEmail);
  const concurrencyKey = service.otpKey(concurrencyEmail);
  const beforeConcurrency = await redis.exists(concurrencyKey);
  const concurrencyResults = await Promise.all([
    service.validateOtp(concurrencyEmail, lastOtp),
    service.validateOtp(concurrencyEmail, lastOtp),
  ]);
  const concurrencySuccesses = concurrencyResults.filter(Boolean).length;
  const afterConcurrency = await redis.exists(concurrencyKey);

  await save('10-concurrencia-atomica.html', page(
    'Dos validaciones simultáneas',
    `ejecución ${runId}`,
    [
      ['Clave antes', beforeConcurrency === 1 ? 'EXISTS = 1' : 'EXISTS = 0', beforeConcurrency === 1 ? 'ok' : 'fail'],
      ['Petición A', concurrencyResults[0] ? 'ÉXITO (OTP consumido)' : 'RECHAZADA', concurrencyResults[0] ? 'ok' : 'info'],
      ['Petición B', concurrencyResults[1] ? 'ÉXITO (OTP consumido)' : 'RECHAZADA', concurrencyResults[1] ? 'ok' : 'info'],
      ['Total de éxitos', `${concurrencySuccesses} (esperado: exactamente 1)`, concurrencySuccesses === 1 ? 'ok' : 'fail'],
      ['Clave después', afterConcurrency === 0 ? 'EXISTS = 0 — eliminada atómicamente' : 'EXISTS = 1', afterConcurrency === 0 ? 'ok' : 'fail'],
    ],
  ));

  const expiryEmail = 'expiry.evidence@example.com';
  await service.requestOtp(expiryEmail);
  const expiryKey = service.otpKey(expiryEmail);
  const initialTtl = await redis.ttl(expiryKey);
  const expiryOtp = lastOtp;
  const startedAt = Date.now();
  await new Promise((resolve) => setTimeout(resolve, (OTP_TTL_SECONDS + 1) * 1000));
  const elapsed = Date.now() - startedAt;
  const afterExpiry = await redis.exists(expiryKey);
  const ttlAfterExpiry = await redis.ttl(expiryKey);
  const acceptedAfterExpiry = await service.validateOtp(expiryEmail, expiryOtp);

  await save('07-expiracion-real.html', page(
    'Expiración real después de 60 segundos',
    `ejecución ${runId}`,
    [
      ['TTL inicial', `${initialTtl} segundos`, initialTtl >= 58 && initialTtl <= 60 ? 'ok' : 'fail'],
      ['Espera real medida', `${elapsed} ms`, elapsed >= 61_000 ? 'ok' : 'fail'],
      ['EXISTS <key> después', `${afterExpiry} — clave desaparecida`, afterExpiry === 0 ? 'ok' : 'fail'],
      ['TTL <key> después', `${ttlAfterExpiry} (Redis: -2 significa clave inexistente)`, ttlAfterExpiry === -2 ? 'ok' : 'fail'],
      ['Intento de validación', acceptedAfterExpiry ? 'ACEPTADO' : `RECHAZADO — ${GENERIC_VALIDATION_FAILURE}`, acceptedAfterExpiry ? 'fail' : 'ok'],
    ],
  ));

  await writeFile(path.join(outputDirectory, 'resultados.json'), JSON.stringify({
    runId,
    generatedAt: new Date().toISOString(),
    ttl: { initialPttl: pttl, configuredSeconds: OTP_TTL_SECONDS },
    expiry: { elapsedMs: elapsed, existsAfter: afterExpiry, ttlAfter: ttlAfterExpiry, acceptedAfter: acceptedAfterExpiry },
    concurrency: { results: concurrencyResults, successes: concurrencySuccesses, existsAfter: afterConcurrency },
  }, null, 2));

  if (exists !== 1 || !stored?.match(/^[a-f0-9]{64}$/) || stored === lastOtp || concurrencySuccesses !== 1 || afterConcurrency !== 0 || afterExpiry !== 0 || ttlAfterExpiry !== -2 || acceptedAfterExpiry) {
    process.exitCode = 1;
  }
} finally {
  await redis.quit();
}

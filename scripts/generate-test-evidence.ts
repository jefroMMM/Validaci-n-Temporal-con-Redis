import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('No se encontró el ejecutable interno de npm.');
const commands = [
  ['typecheck', ['run', 'typecheck']],
  ['lint', ['run', 'lint']],
  ['build', ['run', 'build']],
  ['tests rápidos', ['test']],
] as const;

const outputs: string[] = [];
for (const [label, args] of commands) {
  const { stdout, stderr } = await run(process.execPath, [npmCli, ...args], { cwd: process.cwd(), timeout: 120_000 });
  outputs.push(`$ npm ${args.join(' ')}\n${stdout}${stderr}\n[${label}: CORRECTO]`);
}

const ansiPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const clean = outputs.join('\n\n').replace(ansiPattern, '');
const escaped = clean.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Pruebas automatizadas</title><style>
*{box-sizing:border-box}body{margin:0;background:#0b1020;color:#e8ebf2;font-family:Segoe UI,Arial,sans-serif;padding:34px}.wrap{max-width:1180px;margin:auto}.head{display:flex;justify-content:space-between;align-items:end;margin-bottom:18px}.eyebrow{font-size:12px;letter-spacing:.18em;color:#7e8ba4;font-weight:700}h1{font-size:34px;margin:7px 0 0}.badge{color:#72e5a6;background:#113426;border:1px solid #1e6545;border-radius:999px;padding:8px 13px;font-size:12px}.terminal{background:#121a2d;border:1px solid #2c3650;border-radius:17px;box-shadow:0 28px 65px #03050b99;overflow:hidden}.bar{height:44px;background:#192237;border-bottom:1px solid #2c3650;padding:14px 18px;color:#92a0b9;font:12px Consolas,monospace}pre{margin:0;padding:23px 28px;font:13px/1.45 Consolas,'Courier New',monospace;white-space:pre-wrap;color:#cbd3e2}.foot{color:#7d899f;font-size:12px;margin-top:14px;text-align:right}</style></head><body><div class="wrap"><div class="head"><div><div class="eyebrow">EVIDENCIA AUTOMATIZADA REAL</div><h1>Calidad del proyecto verificada</h1></div><div class="badge">✓ Todo pasó</div></div><div class="terminal"><div class="bar">PowerShell · ${new Date().toISOString()}</div><pre>${escaped}</pre></div><div class="foot">Salida capturada directamente de los comandos del proyecto.</div></div></body></html>`;

const outputDirectory = path.join(process.cwd(), 'docs', 'evidencias', 'resultados');
await mkdir(outputDirectory, { recursive: true });
await writeFile(path.join(outputDirectory, '09-pruebas-automatizadas.html'), html, 'utf8');

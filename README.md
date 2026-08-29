# Validación Temporal con Redis mediante OTP

Aplicación web académica para solicitar y validar códigos OTP por correo. El backend está escrito en TypeScript; Redis es el almacenamiento temporal y Mailpit permite ver los correos localmente.

Repositorio: [https://github.com/jefroMMM/Validaci-n-Temporal-con-Redis](https://github.com/jefroMMM/Validaci-n-Temporal-con-Redis)

## Características de seguridad

- OTP de seis dígitos generado únicamente por el backend mediante `crypto.randomInt`; no usa `Math.random()` y nunca está hardcodeado.
- Redis aplica una vigencia real de 60 segundos con `SET ... EX 60`. El contador web solo informa y no decide la validez.
- El endpoint de solicitud jamás devuelve el OTP: se entrega por SMTP/Mailpit.
- El código no se guarda en claro. Redis conserva un HMAC-SHA-256 del correo normalizado y OTP.
- Una solicitud nueva reemplaza el OTP anterior del mismo correo.
- Un Lua `EVAL` compara el HMAC y elimina la clave dentro de la misma operación atómica; el OTP no se puede reutilizar.
- OTP incorrecto, expirado, inexistente o reutilizado devuelve el mismo mensaje seguro y `401`.
- Límites por correo/IP con Redis, Helmet, validación de entradas y respuestas OTP sin caché.

## Requisitos

- Node.js 20 o superior.
- Docker Desktop con Docker Compose.

## Instalación y arranque

```powershell
git clone https://github.com/jefroMMM/Validaci-n-Temporal-con-Redis.git
cd Validaci-n-Temporal-con-Redis
Copy-Item .env.example .env
npm install
docker compose up -d redis mailpit
npm run dev
```

La app queda en [http://localhost:3000](http://localhost:3000) y Mailpit en [http://localhost:8025](http://localhost:8025). Para ejecutar la versión compilada:

```powershell
npm run build
npm start
```

Para detener Redis y Mailpit: `docker compose down`.

## Variables de entorno

Copie `.env.example` a `.env`. `.env` está ignorado por Git y no debe publicarse.

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto HTTP; predeterminado `3000`. |
| `REDIS_URL` | URL de Redis; local `redis://localhost:6379`. |
| `OTP_HMAC_SECRET` | Secreto privado aleatorio de al menos 32 caracteres para HMAC e identificadores de clave. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Conexión SMTP; Mailpit local usa `localhost`, `1025`, `false`. |
| `SMTP_FROM` | Remitente del correo OTP. |

Genere un secreto nuevo con:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Flujo de uso

1. Abra `http://localhost:3000`, ingrese un correo válido y solicite el código.
2. Consulte el correo en Mailpit (`http://localhost:8025`).
3. Escriba el OTP de seis dígitos y valide.
4. La respuesta correcta confirma la validación; cualquier fallo OTP usa el mensaje genérico.

La solicitud responde `202` con `expiresInSeconds: 60` y sin OTP. La validación responde `200` únicamente al consumir el código.

## Convención de claves, TTL y Redis

La clave es `otp:v1:<HMAC-SHA-256-del-correo-normalizado>`. El correo no aparece en claro. El valor es otro HMAC-SHA-256 derivado de correo y OTP; el comando conceptual es:

```text
SET otp:v1:<identificador> <hmac-del-otp> EX 60
```

Redis elimina la clave aunque el navegador se cierre o el contador visual se atrase. Para revisar la vigencia en los primeros 60 segundos:

```powershell
docker compose exec redis redis-cli --scan --pattern "otp:v1:*"
docker compose exec redis redis-cli TTL "<clave-obtenida>"
```

## Prevención de reutilización y concurrencia

La validación no realiza un `GET` y luego `DEL` desde Node. Calcula el HMAC candidato y ejecuta un Lua `EVAL` que lee la clave, rechaza la ausencia, compara el HMAC y, solo al coincidir, ejecuta `DEL` y devuelve éxito. Redis ejecuta ese script atómicamente, así que dos solicitudes concurrentes del mismo OTP no pueden ganar ambas.

Los estados incorrecto, vencido, inexistente y usado comparten `401` y el mensaje `No se pudo validar el código. Solicita uno nuevo e inténtalo nuevamente.` No se devuelven causas internas, stack traces ni secretos.

## Pruebas y evidencias

Con Redis activo ejecute:

```powershell
npm run typecheck
npm run lint
npm run build
npm test
npm run test:expiry
```

`npm test` cubre solicitud sin filtración del OTP, TTL cercano a 60, éxito/borrado, fallos genéricos, reemplazo, concurrencia y entradas inválidas. `npm run test:expiry` espera realmente más de 60 segundos y confirma que Redis eliminó la clave y el OTP es rechazado.

Para regenerar la evidencia técnica:

```powershell
npm run evidence:functional
npm run evidence:tests
npm run evidence:concurrency
```

Las diez capturas solicitadas se guardan en `docs/evidencias/`. Las ejecuciones de soporte reproducibles están en `docs/evidencias/resultados/`. Las imágenes no contienen secretos persistentes; los correos son direcciones de prueba `example.com` y los OTP mostrados ya fueron consumidos o caducaron.

## Estructura

`src/` contiene el backend; `public/` la interfaz; `tests/` las integraciones Redis; `scripts/` la generación reproducible de evidencia; `docs/evidencias/` las capturas; y `entregables/` el informe Word/PDF.

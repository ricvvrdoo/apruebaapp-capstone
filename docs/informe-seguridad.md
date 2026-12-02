# Seguridad del backend del alumno: informe de cierre

**Estado al 02-12-2026 (`main` en `2d84444`).**

- Los seis hallazgos de seguridad del sistema recibido están cerrados.
- Se agregaron:
  - límite de intentos (PB-07);
  - rotación y revocación del token de renovación (PB-08);
  - contadores del alumno sin actualizaciones perdidas (T-15);
  - códigos de error alineados con el documento de la API (T-16).
- Todo está cubierto por `npm run smoke` (348 verificaciones), que corre en cada Pull
  Request.
- `DEMO_MODE` sigue activo hasta después de la presentación final, porque la demo lo usa.
- Lo que queda en la sección "Pendientes" depende de cuentas o decisiones de la empresa
  y está fuera del alcance acordado.

Backend: `aprueba/aprueba_student_web/backend`. Los hallazgos de origen están
listados por la empresa en `backend/ENDPOINTS_GAP.md` ("Hallazgos de seguridad
preexistentes").

## Cerrados en `sec/cierre-hallazgos-acotado`

| Hallazgo | Corrección |
|---|---|
| `POST /auth/social` acepta un idToken falsificable | Fuera de `DEMO_MODE` responde `503`. Dentro, el token demo ya no puede entrar a cuentas con contraseña (`409 EMAIL_LINKED_OTHER_PROVIDER`, el código del documento de la API). |
| `JWT_SECRET` cae a `'dev-secret'` | Con `NODE_ENV=production`, el API no arranca si falta, es un valor de ejemplo o tiene menos de 32 caracteres. |
| `GET /groups/:id/invitations` sin validar membresía | Solo los miembros ven los correos invitados (`403 NOT_GROUP_MEMBER`). |
| `POST /me/subscription/change` sin validar plan ni pago | Valida plan y ciclo. Sin pagos integrados, solo funciona en `DEMO_MODE`. |
| `POST /invitations/:token/accept` sin ligar al correo ni vencer | Solo la cuenta del correo invitado acepta (`403 INVITATION_EMAIL_MISMATCH`), y la invitación vence a los 7 días. |
| Webhook de Stripe sin verificar firma | Deshabilitado siempre (`503 PAYMENTS_DISABLED`). |
| `cors()` abierto | Solo los orígenes de `CORS_ORIGINS`; en producción, ninguno por defecto. |
| Sin cabeceras de seguridad | `helmet`. |

Todas las correcciones tienen pruebas en `npm run smoke`, sección `[12]`.

## Límite de intentos (`sec/limite-intentos`, PB-07)

Contador compartido en Firestore (colección `rateLimits`), actualizado con una
transacción: en Vercel cada instancia tiene su propia memoria, así que un contador
en memoria no frena a quien reparte sus intentos entre instancias. Ventana fija;
el id de cada contador es un hash SHA-256 de la clave, para no guardar correos ni
IP en claro. El campo `expiresAt` permite activar una política TTL de Firestore
que borre los contadores vencidos.

| Endpoint | Límite | Respuesta |
|---|---|---|
| `POST /auth/login` | 5 fallos por correo o 20 por IP en 15 minutos. Mientras dure el bloqueo se rechaza incluso la contraseña correcta; un acceso correcto reinicia el contador del correo | `429 TOO_MANY_ATTEMPTS` con `Retry-After` |
| `POST /auth/password/forgot` | 5 solicitudes por correo (exista o no la cuenta) o 20 por IP en 15 minutos | `429 RATE_LIMITED` con `Retry-After` |
| `GET /me/data-export` | 5 exportaciones por alumno por hora | `429 EXPORT_RATE_LIMITED` con `Retry-After` |

La IP se toma de `X-Forwarded-For` solo detrás de un proxy de confianza: en Vercel
(que sobrescribe la cabecera) o con `TRUST_PROXY`. Sin eso, cualquiera podría
inventarla para evadir el límite por IP. Pruebas en `npm run smoke`, secciones
`[27]` y `[28]`.

El límite de `GET /search` (30 por minuto por alumno) sigue en memoria: frena
ráfagas por instancia, que es suficiente para una búsqueda que solo lee datos del
propio alumno.

## Rotación y revocación del token de renovación (`sec/rotacion-tokens`, PB-08)

Cada token de renovación lleva un identificador único (`jti`) y la familia de la
sesión (`fam`), y se registra en la colección `refreshTokens` (sin guardar el token).

| Situación | Respuesta |
|---|---|
| `POST /auth/refresh` con un token vigente | `200` con un par nuevo; el token usado queda marcado y deja de servir |
| Reuso de un token ya renovado dentro de 30 segundos (dos pestañas o peticiones a la vez) | `401 REFRESH_TOKEN_INVALID`, sin cerrar la sesión |
| Reuso pasado ese margen (posible robo) | `401 REFRESH_TOKEN_REUSED` y se revoca la familia completa: el alumno vuelve a iniciar sesión |
| Token vencido | `401 REFRESH_TOKEN_EXPIRED` |
| Token emitido antes de la rotación (sin `jti`) | `401 REFRESH_TOKEN_INVALID`: hay que iniciar sesión una vez |
| `POST /auth/logout` con `refreshToken` | Revoca esa familia (aunque el token esté vencido), solo si es del propio alumno. Sin `refreshToken` responde `204` igual, por compatibilidad |
| Cambio de contraseña (`/auth/password/reset`) o cuenta suspendida | Se revocan las sesiones abiertas del alumno |

La marca de uso se hace con una transacción: de dos renovaciones simultáneas, solo
una encuentra el token sin usar. El sitio web hace una sola renovación a la vez y
relee el token si otra pestaña ya lo rotó; la app ya lo hacía. Ambos envían el
`refreshToken` al cerrar sesión. El campo `expiresAt` permite una política TTL de
Firestore para borrar los registros vencidos. Eliminar la cuenta borra sus
registros. Pruebas en `npm run smoke`, secciones `[19]` y `[29]`.

## `DEMO_MODE`

Mientras no haya usuarios reales, los atajos de prueba quedan detrás de
`DEMO_MODE=true` (ver `src/lib/demo.js`):

- activar un plan sin pagar (`/checkout/sessions`, `/confirm`, `/me/subscription/change`);
- login social con el token demo `proveedor:email:nombre`;
- tokens de teléfono `dev:+56912345678`, incluso con `NODE_ENV=production`.

**Debe apagarse antes de que entren usuarios reales.**

## Pendientes (fuera del alcance acordado)

Dependen de cuentas, dominios o decisiones de la empresa, que no respondió las
preguntas de alcance. Se resuelven **antes de tener usuarios reales**.

| Pendiente | Qué implica | Por qué se posterga | Depende de |
|---|---|---|---|
| Refresh token en cookie `httpOnly` en web | Cambiar backend y frontend web; CORS con credenciales | Lo exige `Aprueba_API_Backend.docx`. Toca el frontend y el login que se está probando. | — |
| Verificar los idToken de Google y Apple en `/auth/social` | Clientes OAuth en Google Cloud y Apple Developer | Apple Developer cuesta US$99 al año. | **Empresa**: ¿login social en el MVP? |
| Firma del webhook de Stripe | `stripe.webhooks.constructEvent` sobre el cuerpo crudo | Pagos fuera del alcance. | **Empresa**: ¿se implementan pagos? |
| Teléfono con Firebase Auth real | Números de prueba en Firebase Auth; app Flutter conectada a Firebase | Depende de integrar la app Flutter. | — |
| Registro desde el frontend web | El frontend web no envía `phoneToken`; el backend lo exige por defecto | Mientras tanto, `PHONE_VERIFICATION_REQUIRED=false` para probar el registro web. | — |

## Otros hallazgos (consistencia de datos)

No son de seguridad, pero afectan la calidad de los datos. Se detectaron al
corregir las respuestas duplicadas (`fix/doble-envio-respuesta`).

| Hallazgo | Qué pasa | Impacto | Corrección posible |
|---|---|---|---|
| Repeticiones que no se pueden responder | Si el alumno ya respondió todas las preguntas de la ventana aleatoria, `GET /practice/next` le ofrece una repetida. Como el frontend no envía `sessionId`, `POST /questions/:id/answer` responde `409 ALREADY_ANSWERED` para esa pregunta siempre. | Bajo mientras el banco sea grande (1.365 preguntas). Crece con el uso o con bancos chicos. | Que el cliente envíe un `sessionId` por sesión de práctica, o que `/practice/next` no ofrezca repeticiones que no se pueden responder. **Corregido en el sitio web (T-23):** envía un `sessionId` nuevo en cada visita a la práctica (`e2e/practica.test.js`). **Pendiente en la app:** `question_screen.dart` llama a `submit()` sin `sessionId`, por lo que el problema persiste allí. |
| ~~Actualizaciones perdidas en el documento del usuario~~ | **Corregido en `sec/contadores-atomicos` (T-15).** El usuario se guarda con una transacción que relee el documento y aplica solo lo que cambió la petición: las medallas, la cuota y los regalos del día como diferencias, y el resto de los campos tocados tal cual (`lib/userStore.js`). Un gasto simultáneo que dejaría saldo negativo responde `422`; el bono de cuota y el premio diario no se entregan dos veces. | Sección `[30]` de la prueba: contra el emulador de Firestore, el código anterior perdía 4 de 6 incrementos de cuota y el cambio de tema; el nuevo, ninguno. | — |

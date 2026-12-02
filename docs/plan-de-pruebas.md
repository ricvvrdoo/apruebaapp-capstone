# Plan de pruebas

Describe qué se prueba en Aprueba, con qué herramienta, con qué criterios se acepta un
cambio y qué resultados tiene el sistema al cierre del proyecto. Se complementa con los
[requisitos no funcionales](requisitos-no-funcionales.md), la
[Definition of Done](scrum/definition-of-done.md) y el
[manual técnico](manual-tecnico.md#6-pruebas) (cómo ejecutar cada comando).

## 1. Alcance y objetivos

**Objetivo:** que cada cambio llegue a `main` con evidencia automática de que no rompe las
reglas de negocio, la seguridad ni el contrato de la API, y que el rendimiento de la
práctica se mantiene bajo el umbral acordado.

| Dentro del alcance | Fuera del alcance |
|---|---|
| API REST (Node.js y Express): autenticación, autorización, cuota, medallas, grupos, privacidad | Pagos reales: el webhook de pagos está deshabilitado y los planes solo se activan en `DEMO_MODE` |
| Sitio web (React): compilación y flujos principales en navegador | Envío real de SMS: el SMS lo envía el cliente Flutter con Firebase Auth; el backend solo valida el token |
| App móvil (Flutter): modelos, contrato con la API, pantallas y accesibilidad | App en iOS: sin configuración de firma ni dispositivo disponible |
| Contrato OpenAPI 3.1 | Consola de administración y generador de preguntas con IA (fuera del proyecto por acuerdo con la empresa) |
| Rendimiento de `GET /practice/next` | Pruebas de carga con muchos usuarios simultáneos y pruebas de penetración externas |

## 2. Tipos de prueba, herramienta y estado

| Tipo | Herramienta | Qué cubre | Dónde corre |
|---|---|---|---|
| Unitarias del backend | `npm test` (`node --test`, sin dependencias nuevas) | Cuota y zona horaria, medallas, JWT, sesiones con rotación, `userStore` y middleware de autenticación y plan de pago. Usan el driver en memoria con `MEMORY_PERSIST=false` | Local y CI |
| Integración de la API | `npm run smoke` | 348 verificaciones sobre los endpoints: permisos, cuota, medallas, grupos, tutores, privacidad y errores | Local y CI (memoria); local contra el emulador de Firestore |
| **Seguridad** | `npm run smoke`, secciones [12], [14], [15], [19] a [21], [27] a [29] | Suplantación del login social, planes sin pago, documentación protegida, CORS, suspendidas que no renuevan, algoritmo JWT, tamaño del cuerpo, límite de intentos (`429`), rotación y reuso de tokens | Local y CI |
| Concurrencia | `npm run smoke`, secciones [13] y [30] | Dos envíos de la misma respuesta generan un solo registro; respuestas, canjes y premios simultáneos no pierden actualizaciones | Sección [13] en memoria y CI; sección [30] contra el emulador de Firestore |
| Contrato | `npm run openapi:verificar` | Las 89 rutas del código están documentadas en OpenAPI 3.1 | Local y CI |
| App móvil | `flutter test` | Modelos, contrato con la API, pantallas de Inicio, práctica y Ajustes, y accesibilidad (10 archivos de prueba) | Local y CI (Flutter 3.47.6) |
| Navegador (sitio web) | `npm run test:e2e` (Playwright con Edge o Chrome) | Inicio y Ajustes: estados de carga y error, teclado, inglés, celular y eliminación de la cuenta | Solo local: necesita la API, el sitio y un navegador levantados |
| **Rendimiento** | `npm run rendimiento` | Tiempo de `GET /practice/next` (sección 3) | Local o contra la API publicada |
| Integración continua | GitHub Actions (`.github/workflows/ci.yml`) | Ejecuta todo lo automatizable en cada Pull Request y en cada cambio a `main`, sin secretos | GitHub |

## 3. Prueba de rendimiento

`src/seed/rendimiento.js` inicia sesión una vez y hace N solicitudes en serie a
`GET /practice/next`, descarta las primeras (calentamiento) e informa mínimo, promedio,
p50, p95 y máximo.

```bash
cd aprueba/aprueba_student_web/backend
npm run rendimiento                              # API local en http://localhost:4100, 50 solicitudes
SOLICITUDES=100 npm run rendimiento              # más muestras

# Contra la API publicada (solo lecturas; ver las precauciones):
API_URL=https://aprueba-api.vercel.app SOLICITUDES=20 \
  RENDIMIENTO_EMAIL=<usuario con plan de pago> RENDIMIENTO_PASSWORD=<contraseña> npm run rendimiento
```

- **Criterio (RNF-13):** `GET /practice/next` bajo **300 ms**. El script compara el p95 con
  `LIMITE_MS` (300 por defecto) y termina con código 1 si lo supera o si hubo errores.
- **Usuario con plan de pago:** los planes de pago no tienen cuota diaria, así que la
  medición no depende de cuántas preguntas se respondieron. En local usa un usuario del
  seed de ejemplo.
- **Cuidado de la cuota gratuita:** cada solicitud lee de Firestore. Contra un servidor que
  no es local el script exige credenciales explícitas, limita a 30 solicitudes y nunca
  asume la contraseña del seed. Solo hace lecturas, salvo el inicio de sesión, que registra
  un token de renovación.

## 4. Casos de prueba principales

Cada caso se ejecuta de forma automática; la columna "Dónde" indica la verificación y el
resultado se reporta en la sección 6.

| ID | Caso | Pasos | Resultado esperado | Dónde |
|---|---|---|---|---|
| CP-01 | Inicio de sesión correcto | `POST /auth/login` con credenciales válidas | 200 con token de acceso (15 min) y de renovación (30 días) | smoke [28] y [29]; `jwt.test.js` |
| CP-02 | Intentos fallidos de inicio de sesión | Cinco intentos fallidos con el mismo correo y un sexto | Cinco `401` y el sexto `429 TOO_MANY_ATTEMPTS` con `Retry-After` de hasta 15 min, también desde otra IP | smoke [28] |
| CP-03 | Acceso correcto reinicia el contador | Cuatro fallos, un acceso correcto y cuatro fallos más | El acceso correcto entra y los fallos siguientes vuelven a ser `401`, no `429` | smoke [28] |
| CP-04 | Renovar la sesión | `POST /auth/refresh` con el token vigente | 200 con un token de renovación nuevo de la misma familia; el anterior deja de servir | smoke [29]; `sessions.test.js` |
| CP-05 | Robo de token de renovación | Reusar un token ya usado pasados 30 s | `401 REFRESH_TOKEN_REUSED` y toda la familia revocada; dentro de los 30 s es una carrera inocente (`401` sin revocar) | smoke [29]; `sessions.test.js` |
| CP-06 | Cerrar sesión | `POST /auth/logout` con el token de renovación | El token y los de su familia dejan de renovar | smoke [29]; `sessions.test.js` |
| CP-07 | Responder una pregunta dos veces a la vez | Dos envíos simultáneos de la misma respuesta | Un solo registro, sin duplicados | smoke [13] |
| CP-08 | Cuota diaria | Plan gratuito con y sin bonos; plan de pago | Base 10, +5 por colegio, +5 por dirección, máximo 20; planes de pago sin límite; se reinicia a la medianoche del alumno | `quota.test.js`; smoke [24] |
| CP-09 | Canjear medallas | Canjear con 4, 5 y 12 bronces | Con 5 se canjea 1 por una plata; con 4 no se puede; el saldo nunca queda negativo | `medals.test.js`; `userStore.test.js`; smoke [18], [23] |
| CP-10 | Función de plan de pago con plan gratuito | Contactar a un tutor con plan `free` | `403 PLAN_REQUIRED` con los planes disponibles | `middleware.test.js`; smoke [6] y [10] |
| CP-11 | Suplantación y planes sin pago | Login social con el correo de una cuenta con contraseña; activar un plan sin `DEMO_MODE` | Rechazados | smoke [12] |
| CP-12 | CORS | Llamar desde un origen no permitido | Sin cabecera `Access-Control-Allow-Origin`; el origen del sitio web sí se acepta | smoke [15] |
| CP-13 | Privacidad | Exportar los datos y eliminar la cuenta | La exportación incluye lo propio y no incluye datos de otros; la sexta exportación en una hora da `429`; tras eliminar, la cuenta deja de existir y lo compartido queda anonimizado | smoke [27]; `e2e/ajustes.test.js` |
| CP-14 | Actualizaciones simultáneas del alumno | Dos peticiones a la vez que ganan medallas o cambian ajustes | Ninguna se pierde; dos gastos a la vez no dejan saldo negativo (`422`) | smoke [30]; `userStore.test.js` |
| CP-15 | Rendimiento de la práctica | `npm run rendimiento` | p95 de `GET /practice/next` bajo 300 ms y sin errores | `rendimiento.js` |

## 5. Criterios de aceptación

Un cambio se integra a `main` cuando:

1. `npm test` y `npm run smoke` terminan con **0 fallos**.
2. `npm run openapi:verificar` confirma que todas las rutas están documentadas.
3. La **CI termina en verde** en el Pull Request (API, sitio web y app).
4. Si el cambio toca datos o concurrencia, el smoke también pasa contra el emulador de
   Firestore.
5. Toda corrección de seguridad queda cubierta por una verificación nueva en el smoke o una
   prueba unitaria.
6. Si el cambio puede afectar el tiempo de respuesta de la práctica, `npm run rendimiento`
   cumple el umbral de 300 ms.

El proyecto se da por probado cuando, además, los requisitos no funcionales de seguridad
(RNF-01 a RNF-10), fiabilidad (RNF-17 a RNF-19) y rendimiento (RNF-13) tienen una
verificación automática o una medición registrada.

## 6. Resultados al cierre

| Verificación | Resultado | Fecha y entorno |
|---|---|---|
| Pruebas unitarias del backend (`npm test`) | **98 de 98** pasan | 02-12-2026, local (Windows, Node 22) |
| Smoke (`npm run smoke`) | **348 ok / 0 fallos** | 02-12-2026, en memoria y contra el emulador de Firestore (contenedores de Docker Compose) |
| Contrato OpenAPI (`npm run openapi:verificar`) | **89 de 89** rutas documentadas | 02-12-2026, local |
| App móvil (`flutter test`) | **73 de 73** pruebas | 02-12-2026, local y en la CI (Flutter 3.47.6) |
| Rendimiento de `GET /practice/next` | Promedio **178,6 ms**, p50 162,0 ms, p95 **276,9 ms**, máximo 386,2 ms; 100 de 100 solicitudes correctas | 02-12-2026, API en Docker Compose con el emulador de Firestore, sobre Docker Desktop en Windows |
| Rendimiento en producción (RNF-13) | 100 a 125 ms | Medición del 30-09-2026 contra la base de producción |

**Lectura del resultado de rendimiento.** El p95 de 276,9 ms cumple el criterio, pero está
más cerca del límite que la medición en producción porque el emulador de Firestore corre
dentro de Docker Desktop, con una capa de red adicional. El criterio del RNF-13 se refiere a
la base de producción, y su última medición (100 a 125 ms) es de antes de la rotación de
tokens y de las transacciones del alumno. Queda pendiente repetirla contra la API publicada
con el script (hasta 30 solicitudes) para actualizar esa cifra.

## 7. Limitaciones y trabajo futuro

- Las pruebas de navegador del sitio web no corren en la CI: necesitan la API y un navegador
  instalado.
- La prueba de concurrencia de la sección [30] solo tiene sentido contra Firestore; en la
  CI corre con el driver en memoria, que es atómico dentro de un proceso.
- No hay pruebas de carga con muchos usuarios simultáneos ni una auditoría de seguridad
  externa.
- La app no tiene pruebas en dispositivo real ni en iOS.
- Las pruebas unitarias del backend cubren las reglas críticas (RNF-23); las rutas se prueban
  a través del smoke.

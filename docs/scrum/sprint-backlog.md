# Sprint Backlog

Registro de cada sprint: objetivo, elementos comprometidos y resultado. Los IDs
corresponden al [Product Backlog](product-backlog.md).

> Los sprints 0 a 2 se reconstruyeron el 23-10-2026 a partir del historial del
> repositorio (commits y Pull Requests). Desde el Sprint 3, este documento se
> actualiza en cada Sprint Planning y Sprint Review.

## Cierre — en curso

**Semanas 16 y 17 · 27-11 al 05-12-2026**

**Objetivo:** corregir lo observado en la revisión de evidencias de la sede, cerrar el
límite de intentos y la rotación de tokens, y preparar la presentación final. Recibe lo
que los sprints 4 y 5 no alcanzaron a cerrar. Plan de
tareas acordado el 27-11 (T-xx).

| Tarea | ID | Elemento | Responsable | Estado | Observación |
|---|---|---|---|---|---|
| T-10 | PB-19 | README con título Markdown reconocible | Ricardo | Terminado 27-11 | Rama `docs/correcciones-excel` |
| T-11 | PB-19 | Diagrama entidad-relación en el modelo de datos | Ricardo | Terminado 27-11 | Mermaid `erDiagram` en `docs/modelo-datos.md` |
| T-12 | PB-19 | Objetivos visibles en el documento de inicio | Ricardo | Terminado 27-11 | `docs/acta-de-inicio.md`, Guía 1.5 e Informe 1.4 de la Fase 1 |
| T-24 | — | Medallas iguales en Inicio y en la pestaña Medallas de la app | Elías | Terminado 02-12 | Rama `fix/app-medallas`: responder, regalar, canjear beneficios y desbloquear cuota refrescan también `medalWalletProvider`, que además depende de la sesión; prueba `medals_consistency_test.dart` |
| T-13 | PB-07 | Límite de intentos | Ricardo | Terminado 27-11 | Rama `sec/limite-intentos`: login, recuperación y exportación con contador compartido en Firestore (`rateLimits`); smoke `[27]` y `[28]` |
| T-23 | PB-15 | `sessionId` en la práctica del sitio web | Elías | Terminado 02-12 | Rama `fix/web-session-id`: un `sessionId` nuevo por visita a la práctica y prueba de navegador `e2e/practica.test.js`. La app también lo envía desde la integración del cierre (`practice_session.dart`) |
| T-17 | PB-12 | Integración continua en GitHub Actions | Ricardo | Terminado 02-12 | Rama `chore/ci-github-actions`: smoke y OpenAPI de la API, compilación del sitio web y pruebas de la app en cada Pull Request |
| T-21 | PB-13 | Plan de pruebas | Elías | Terminado 02-12 | Rama `docs/plan-de-pruebas` (apilada sobre `test/unitarias-backend`): `docs/plan-de-pruebas.md` y `npm run rendimiento` (p95 de 276,9 ms en local contra el emulador) |
| T-16 | PB-09 | Códigos de error alineados con el documento de la API | Ricardo | Terminado 02-12 | Rama `fix/codigos-error` (apilada sobre `sec/contadores-atomicos`): `VALIDATION_ERROR` e `INVALID_PLAN` según el documento, validación de `PATCH /me` y `EMAIL_LINKED_OTHER_PROVIDER`; smoke `[31]` |
| T-15 | PB-15 | Contadores del alumno sin actualizaciones perdidas | Ricardo | Terminado 02-12 | Rama `sec/contadores-atomicos` (apilada sobre `sec/rotacion-tokens`): `lib/userStore.js`; smoke `[30]` |
| T-14 | PB-08 | Rotación y revocación del token de renovación | Ricardo | Terminado 01-12 | Rama `sec/rotacion-tokens`: registro en `refreshTokens`, detección de reuso, logout que revoca; web y app envían el token al cerrar sesión; smoke `[19]` y `[29]` |
| T-20 | PB-21 | Docker Compose: emulador de Firestore, API y sitio web | Elías | Terminado 02-12 | Rama `chore/docker-compose`: `docker-compose.yml`, Dockerfile de la API y del sitio web (nginx) y del emulador; `/health` con `driver: firestore`, login y smoke 348/0 contra los contenedores |
| T-03 | PB-27 | Presentación final | Ambos | En curso | `Presentación Final del proyecto.pptx` en `Documentos Duoc/FASE 3/Evidencias Grupales/`; presentada al profesor el 27-11, ante la comisión el 03-12 |
| T-01 | — | 3.1 Diario de reflexión Fase 3 de Ricardo | Ricardo | Terminado 01-12 | `Documentos Duoc/FASE 3/Evidencias Individuales/Ricardo Rodríguez/` |
| T-02 | — | 3.1 Diario de reflexión Fase 3 de Elías | Elías | Terminado 02-12 | `Documentos Duoc/FASE 3/Evidencias Individuales/Elías Millahuala/` |
| T-22 | PB-12 | Pruebas unitarias del backend | Elías | Terminado 02-12 | Rama `test/unitarias-backend`: `npm test` (98 pruebas) de cuota, medallas, JWT, sesiones, `userStore` y middleware; paso nuevo en la CI |
| T-04 | — | 3.2 Autoevaluación Fase 3 (cada uno) | Ambos | Terminado 01-12 | Formativa (0 %); no se sube al repositorio |
| T-08 | — | Evidencias de Fase 3 en el repositorio | Ambos | Terminado 02-12 | Presentación, planilla y 3.1 de ambos |

## Sprint 5 — cerrado

**Semanas 15 y 16 · 16-11 al 28-11-2026**

**Objetivo planificado:** Docker, configuración de iOS, documentación y estabilización.

| ID | Elemento | Responsable | Puntos | Resultado |
|---|---|---|---|---|
| PB-07 | Límite de intentos (arrastrado del Sprint 3) | Ricardo | 5 | Terminado el 27-11 (PR #20) |
| PB-19 | Correcciones de la revisión de la sede: README, diagrama entidad-relación y objetivos | Ricardo | — | Terminado el 27-11 (PR #19) |
| — | Ícono y pantalla de arranque de la app | Ricardo | — | Terminado el 27-11 (PR #18) |
| PB-21 | Docker Compose | Elías | 8 | Sin avance; pasa al cierre |
| PB-26 | Configuración de iOS | Ricardo | 2 | Se declara trabajo futuro (27-11) |

**Completado:** 5 puntos. **Resultado:** objetivo parcial. El avance del sprint se
concentró el 27-11, cuando se acordó el plan de tareas de cierre (T-xx) con prioridades
y responsables.

## Sprint 4 — cerrado

**Semanas 13 y 14 · 02-11 al 14-11-2026**

**Objetivo planificado:** cierre de flujos, consistencia de datos e integración de la app.

| ID | Elemento | Responsable | Puntos | Resultado |
|---|---|---|---|---|
| PB-13 | Plan de pruebas | Elías | 2 | Sin avance; pasa al cierre |
| PB-14 | Resolver recorrecciones | Ricardo | 5 | Sin avance; el 27-11 se declara fuera del alcance |
| PB-15 | Consistencia de datos | Ricardo | 5 | Sin avance; contadores atómicos terminados en el cierre (PR #23) |
| PB-25 | App integrada (continuación) | Elías | — | Sin cambios nuevos; lo integrado el 23-10 cumple el elemento |

**Completado:** 0 puntos. **Resultado:** objetivo no cumplido. No se registraron cambios
en el repositorio durante el sprint; sus elementos se replanificaron en el plan de cierre
del 27-11.

## Sprint 3 — cerrado

**Semanas 11 y 12 · 19-10 al 31-10-2026**

**Objetivo:** cerrar las vulnerabilidades restantes, iniciar las pruebas unitarias y
avanzar la integración de los clientes con la API.

| ID | Elemento | Responsable | Puntos | Resultado |
|---|---|---|---|---|
| PB-07 | Límite de intentos en el inicio de sesión | Ricardo | 5 | No se terminó en el sprint; terminado en el Sprint 5 (PR #20) |
| PB-08 | Rotación y revocación de tokens de renovación | Ricardo | 5 | No se terminó en el sprint; terminado en el cierre (PR #22) |
| PB-09 | Endurecimiento de la API | Elías | 3 | Terminado: integrado a `main` el 23-10 |
| PB-12 | Pruebas unitarias de reglas críticas | Elías | 8 | Iniciadas con pruebas de navegador y de modelos de la app; las del backend pasan al cierre |
| PB-16 | Exportar datos y eliminar la cuenta | Elías | 5 | Terminado: integrado a `main` el 23-10 |
| PB-18 | Artefactos Scrum | Ricardo | 3 | Terminado el 23-10 (PR #14) |
| PB-19 | Documentación técnica | Ricardo | 5 | Terminado el 23-10 (PR #14), adelantado del Sprint 5 |
| PB-23 | Mejoras del sitio web | Elías | 5 | Terminado: integrado a `main` el 23-10 |
| PB-25 | App Flutter integrada con la API | Elías | 8 | Terminado: integrado a `main` el 23-10 |

**Comprometido:** 47 puntos. **Completado:** 29 puntos. **Resultado:** objetivo parcial: la
integración de los clientes y la documentación se cumplieron; las vulnerabilidades
restantes y las pruebas unitarias del backend no.

**Notas del sprint:**
- El sprint comenzó con retraso: entre el 08-10 y el 21-10 no se registraron cambios en
  el repositorio. El trabajo se retomó el 22-10.
- Quince commits del 22-10 llegaron a `main` sin Pull Request. Desde el 23-10 todo cambio
  entra por Pull Request (ver [retrospectivas](retrospectivas.md)).

## Sprint 2 — cerrado

**Semanas 9 y 10 · 05-10 al 17-10-2026**

**Objetivo:** cerrar las vulnerabilidades críticas y dejar la app Android compilable.

| ID | Elemento | Responsable | Puntos | Resultado |
|---|---|---|---|---|
| PB-04, PB-05 | Vulnerabilidades críticas | Ricardo | 8 | Terminadas antes de iniciar el sprint (Sprint 1) |
| PB-24 | App Android compilable | Ricardo | 3 | Terminado el 07-10 (PR #13) |

**Completado en el sprint:** 3 puntos. **Resultado:** objetivo cumplido, porque las
vulnerabilidades críticas se adelantaron al Sprint 1. Después del 07-10 no hubo
avance en el resto del sprint.

## Sprint 1 — cerrado

**Semanas 7 y 8 · 21-09 al 03-10-2026**

**Objetivo:** dejar la base de datos operativa y la API desplegada.

| ID | Elemento | Responsable | Puntos | Resultado |
|---|---|---|---|---|
| PB-01 | Migrar la persistencia a Cloud Firestore | Ricardo | 8 | Terminado 30-09 (PR #2) |
| PB-02 | Consultas nativas e índice compuesto | Ricardo | 5 | Terminado 30-09 (PR #2) |
| PB-03 | Importar el banco de preguntas | Ricardo | 3 | Terminado 30-09 (PR #3) |
| PB-04 | Acceso social sin suplantación | Ricardo | 5 | Terminado 30-09 (PR #4), adelantado del Sprint 2 |
| PB-05 | Planes de pago protegidos | Ricardo | 3 | Terminado 30-09 (PR #4), adelantado del Sprint 2 |
| PB-06 | Configuración segura | Ricardo | 5 | Terminado 30-09 y 02-10 (PR #4, #10, #11) |
| PB-10 | Respuestas sin duplicados | Ricardo | 3 | Terminado 30-09 (PR #6) |
| PB-11 | Prueba de integración automatizada | Ricardo | 5 | Terminado 30-09 (se amplía en cada PR) |
| PB-17 | Especificación OpenAPI | Ricardo | 5 | Terminado 02-10 (PR #9, #10), adelantado del Sprint 5 |
| PB-20 | API y sitio web en Vercel | Ricardo | 5 | Terminado 30-09 y 02-10 (PR #5, #7, #11, #12) |
| PB-22 | Sitio web integrado con la API | Ricardo | 3 | Terminado 02-10 (PR #12) |

**Completado:** 50 puntos. **Resultado:** objetivo cumplido el 30-09 y marcado con la
etiqueta `v0.1.0` ("MVP con base de datos operativa"). Se adelantaron elementos de los
sprints 2 y 5.

## Sprint 0 — cerrado

**Semanas 5 y 6 · 07-09 al 19-09-2026**

**Objetivo:** definir el proyecto y preparar el repositorio.

| Elemento | Responsable | Resultado |
|---|---|---|
| Análisis del sistema recibido: código, documentación y vulnerabilidades | Ambos | Terminado |
| Definición del proyecto: objetivos, metodología, plan de trabajo y Carta Gantt | Ambos | Terminado (evidencias de la Fase 1) |
| Repositorio en GitHub con la estructura del proyecto y de las evidencias | Ricardo | Terminado 11-09 |

**Resultado:** objetivo cumplido. Quedó pendiente crear el tablero y el Product Backlog
(se crean el 23-10, en el Sprint 3).

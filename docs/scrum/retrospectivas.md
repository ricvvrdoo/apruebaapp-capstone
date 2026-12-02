# Retrospectivas

Cada retrospectiva revisa el proceso de trabajo del equipo, no solo el producto.
Formato: qué funcionó, qué no funcionó y acciones de mejora con responsable y fecha.
Las acciones abiertas se revisan al comienzo de la retrospectiva siguiente.

## Retrospectiva 1 — sprints 0 a 2

**Fecha:** 23-10-2026 (semana 11, durante el Sprint 3) · **Participantes:** Ricardo
Rodríguez y Elías Millahuala

Primera retrospectiva del proyecto. Debió hacerse al cierre de cada sprint; se hizo
junto con el monitoreo del plan de trabajo de la Fase 2 y cubre los sprints 0 a 2.

### Qué funcionó

- **Ordenar el trabajo por dependencias.** Atacar primero la base de datos y el
  despliegue permitió probar todo lo demás en un entorno real desde el Sprint 1.
- **Pull Requests con vista previa.** Cada cambio se verificó en Vercel antes de
  integrarse, y `main` se mantuvo desplegable.
- **Prueba automatizada desde el inicio.** Detectó regresiones durante las
  correcciones de seguridad y reprodujo el doble envío de respuestas antes de corregirlo.
- **Emulador de Firestore.** Permitió probar la migración sin costo y sin riesgo para
  la base real.
- **Adelantar trabajo cuando convenía.** La especificación OpenAPI se adelantó porque
  la separación entre la API y el sitio web necesitaba un contrato explícito.

### Qué no funcionó

- **No hubo artefactos Scrum.** El Product Backlog, el Sprint Backlog y las actas
  comprometidos en la Fase 1 no se crearon. Sin ellos no era visible qué se había
  atrasado ni quién trabajaba en qué.
- **Ritmo irregular.** El Sprint 1 concentró casi todo el avance y entre el 08-10 y el
  21-10 no hubo cambios en el repositorio.
- **Sin ceremonias registradas.** No se hicieron Sprint Planning, Sprint Review ni
  retrospectivas formales al cierre de cada sprint.
- **Cambios fuera del flujo acordado.** El 22-10 llegaron a `main` commits sin Pull
  Request, y se abrió una rama `develop` que no forma parte de GitHub Flow.

### Acciones de mejora

| # | Acción | Responsable | Fecha | Estado |
|---|---|---|---|---|
| 1 | Crear los artefactos Scrum en `docs/scrum` y actualizarlos en cada Planning y Review | Ricardo | 23-10 | Cumplida: creados el 23-10 (PR #14); su actualización fue irregular (ver retrospectiva 3) |
| 2 | Revisión semanal corta (15 minutos) del Sprint Backlog al cierre de cada semana | Ambos | Desde el 24-10 | No cumplida: no quedó registro de revisiones semanales |
| 3 | Todo cambio entra a `main` por Pull Request, sin push directo | Ambos | Desde el 23-10 | Cumplida: desde el 23-10 todos los cambios entraron por Pull Request (#14 a #25) |
| 4 | Integrar `develop` a `main` mediante Pull Requests por tema (seguridad, privacidad, sitio web, app) y volver a GitHub Flow | Elías | 27-10 | Cumplida: el trabajo de `develop` está en `main` desde el 23-10 y la rama quedó sin trabajo propio |
| 5 | Hacer la retrospectiva al cierre de cada sprint, empezando por el Sprint 3 | Ricardo | 31-10 | Cumplida con atraso: las de los sprints 3 a 5 se hicieron el 02-12 |

## Retrospectiva 2 — Sprint 3

**Fecha:** 02-12-2026 (con atraso; cubre el 19-10 al 31-10) · **Participantes:** Ricardo
Rodríguez y Elías Millahuala

### Qué funcionó

- **Recuperar la visibilidad del trabajo.** Los artefactos Scrum, la documentación
  técnica y los diagramas UML quedaron en el repositorio el 23-10 (PR #14), junto con las
  evidencias de la Fase 2.
- **Volver a GitHub Flow.** El trabajo de `develop` (endurecimiento de la API, privacidad
  de datos, mejoras del sitio web e integración de la app) llegó a `main`, y desde el
  23-10 todo cambio entra por Pull Request.

### Qué no funcionó

- **Inicio tardío.** Entre el 08-10 y el 21-10 no hubo cambios en el repositorio, y el
  sprint arrancó con dos semanas de atraso acumulado.
- **Seguridad sin cerrar.** El límite de intentos y la rotación de tokens, comprometidos
  en el sprint, no se terminaron.
- **Pruebas unitarias del backend sin iniciar.** Solo hubo pruebas de navegador y de la
  app.

### Acciones de mejora

Las acciones de la retrospectiva 1 siguen vigentes; no se agregaron nuevas.

## Retrospectiva 3 — Sprint 4

**Fecha:** 02-12-2026 (con atraso; cubre el 02-11 al 14-11) · **Participantes:** Ricardo
Rodríguez y Elías Millahuala

### Qué no funcionó

- **Sprint sin avance.** No se registraron cambios en el repositorio en las dos semanas.
  Los cuatro elementos comprometidos (PB-13, PB-14, PB-15 y PB-25) quedaron sin avance.
- **Sin ceremonias.** No hubo Sprint Planning ni Review registrados, y el Sprint Backlog
  no se actualizó, así que el atraso no fue visible a tiempo.

### Acciones de mejora

| # | Acción | Responsable | Fecha | Estado |
|---|---|---|---|---|
| 6 | Replanificar lo pendiente en un plan de cierre con tareas por integrante, prioridad (A: antes de la presentación; B: si alcanza; C: después) y fecha | Ambos | 27-11 | Cumplida: plan de tareas T-xx del 27-11 |
| 7 | Declarar el alcance que depende de la empresa como decisión del equipo, en vez de esperar su respuesta | Ambos | 27-11 | Cumplida: decisiones de alcance en la [visión del producto](product-vision.md#decisiones-de-alcance-al-cierre) |

## Retrospectiva 4 — Sprint 5

**Fecha:** 02-12-2026 (cubre el 16-11 al 28-11) · **Participantes:** Ricardo Rodríguez y
Elías Millahuala

### Revisión de acciones anteriores

| # | Acción | Estado | Comentario |
|---|---|---|---|
| 6 | Plan de cierre por tareas | Cumplida | Ordenó el trabajo de las semanas 16 y 17 |
| 7 | Alcance declarado por el equipo | Cumplida | Quedó explícito qué no se entrega y por qué |

### Qué funcionó

- **Plan de tareas con prioridades.** Con el plan del 27-11, las correcciones observadas
  por la sede (README, diagrama entidad-relación y objetivos) y el límite de intentos se
  cerraron ese mismo día, cada uno en su Pull Request.
- **Pruebas que demuestran cada cambio.** El límite de intentos y, en el cierre, la
  rotación de tokens y los contadores atómicos entraron con casos nuevos en la prueba de
  integración, probados en memoria y contra el emulador de Firestore. En los contadores,
  la prueba contra el emulador mostró que el código anterior perdía actualizaciones.
- **Decisiones técnicas acordes con serverless.** El contador de intentos se guarda en
  Firestore porque en Vercel la memoria de cada instancia no se comparte.

### Qué no funcionó

- **Avance concentrado.** Todo el avance del sprint ocurrió el 27-11.
- **Entregables sin terminar.** Docker Compose y las pruebas unitarias del backend no
  se terminaron en el sprint y pasaron al cierre.
- **Dependencia de la empresa.** Las preguntas sobre pagos, login social y hosting no
  tuvieron respuesta, y el alcance se cerró como decisión del equipo.

### Acciones de mejora

| # | Acción | Responsable | Fecha | Estado |
|---|---|---|---|---|
| 8 | Integración continua: que cada Pull Request ejecute automáticamente las pruebas de la API, el sitio web y la app | Ricardo | 02-12 | Cumplida (PR #24) |
| 9 | Dejar por escrito las tareas pendientes de cada integrante, con criterios de aceptación y dependencias | Ricardo | 02-12 | Cumplida |
| 10 | Ensayo cronometrado de la presentación final | Ambos | 03-12 | Pendiente |

---

## Plantilla

```markdown
## Retrospectiva N — Sprint X

**Fecha:** dd-mm-aaaa · **Participantes:**

### Revisión de acciones anteriores
| # | Acción | Estado | Comentario |
|---|---|---|---|

### Qué funcionó
-

### Qué no funcionó
-

### Acciones de mejora
| # | Acción | Responsable | Fecha | Estado |
|---|---|---|---|---|
```

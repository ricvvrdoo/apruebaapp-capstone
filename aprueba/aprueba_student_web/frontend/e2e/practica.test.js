// Pruebas de navegador de la pantalla de practica: el sessionId al responder.
//
// El servidor registra cada respuesta por (alumno, pregunta, sessionId). Antes la web no
// enviaba sessionId, asi que una pregunta ya respondida que volvia a salir respondia
// siempre 409 ALREADY_ANSWERED y el alumno no veia su resultado.
//
// Requisitos, con la API y la web levantadas en local (ver el encabezado de home.test.js):
//   API:  cd ../backend && npm run seed:ejemplo && npm run dev
//         (en backend/.env: PHONE_VERIFICATION_REQUIRED=false, para registrar alumnos sin telefono)
//   Web:  npm run dev          (E2E_WEB=http://localhost:PUERTO si no es el 5174)
//   Test: npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const WEB = process.env.E2E_WEB || 'http://localhost:5174';
const API = `${WEB}/api/v1`;
const CHANNEL = process.env.E2E_BROWSER || 'msedge';

let browser;
const contexts = [];

async function call(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

let seq = 0;
async function newStudent(tests = ['m1']) {
  const email = `e2e-practica${Date.now()}${++seq}@x.cl`;
  const reg = await call('POST', '/auth/register', null, { name: 'Alumno E2E', email, password: 'clave1234', consent: true, country: 'CL', language: 'es', gradeId: 'cl-paes' });
  assert.equal(reg.status, 201, `no se pudo registrar (¿PHONE_VERIFICATION_REQUIRED=false?): ${JSON.stringify(reg.json?.error)}`);
  const token = reg.json.data.accessToken;
  await call('PUT', '/me/preferences', token, { selectedTests: tests, country: 'CL', gradeId: 'cl-paes' });
  return { email, password: 'clave1234', token };
}

// Abre el navegador con la sesion iniciada y va a la practica.
async function practicar({ email, password }, { routes } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/Santiago' });
  contexts.push(ctx);
  const page = await ctx.newPage();
  if (routes) await routes(page);
  await page.goto(`${WEB}/login`);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('form .btn.full').click();
  await page.waitForURL(`${WEB}/`, { timeout: 10000 });
  return page;
}

// Responde la pregunta que muestra la pantalla y devuelve el cuerpo enviado al servidor.
async function responderEnPantalla(page) {
  await page.locator('.opt').first().waitFor({ timeout: 10000 });
  await page.locator('.opt').first().click();
  const [req] = await Promise.all([
    page.waitForRequest((r) => /\/questions\/[^/]+\/answer$/.test(r.url()) && r.method() === 'POST'),
    page.getByRole('button', { name: /Comprobar respuesta/ }).click(),
  ]);
  return req.postDataJSON();
}

const siguiente = (page) => page.getByRole('button', { name: /Siguiente pregunta/ });

before(async () => {
  const up = await fetch(`${WEB}/`).then((r) => r.ok).catch(() => false);
  assert.ok(up, `la web no responde en ${WEB}: levantala con "npm run dev"`);
  assert.ok(await fetch(`${API}/plans`).then((r) => r.ok).catch(() => false), 'la API no responde: levantala con "npm run dev" en backend/');
  browser = await chromium.launch({ channel: CHANNEL, headless: true });
});

after(async () => {
  for (const c of contexts) await c.close().catch(() => {});
  await browser?.close();
});

test('al responder envia un sessionId', async () => {
  const s = await newStudent();
  const page = await practicar(s);
  await page.goto(`${WEB}/practicar?testId=m1`);
  const body = await responderEnPantalla(page);
  assert.equal(typeof body.sessionId, 'string');
  assert.ok(body.sessionId.length >= 8, `sessionId demasiado corto: ${body.sessionId}`);
  assert.match(body.selected, /^[A-E]$/);
  await siguiente(page).waitFor({ timeout: 8000 });
});

test('dentro de una visita todas las respuestas usan el mismo sessionId, y otra visita usa uno nuevo', async () => {
  const s = await newStudent();
  const page = await practicar(s);
  await page.goto(`${WEB}/practicar?testId=m1`);
  const primera = await responderEnPantalla(page);
  await siguiente(page).click();
  const segunda = await responderEnPantalla(page);
  assert.equal(segunda.sessionId, primera.sessionId, 'misma visita, misma sesion');

  // Salir de la practica y volver es otra sesion.
  await page.goto(`${WEB}/`);
  await page.goto(`${WEB}/practicar?testId=m1`);
  const tercera = await responderEnPantalla(page);
  assert.notEqual(tercera.sessionId, primera.sessionId, 'otra visita, otra sesion');
});

test('una pregunta ya respondida que vuelve a salir se puede responder y muestra el resultado', async () => {
  const s = await newStudent();
  // Como respondia la web antes: sin sessionId. Esa respuesta ya existe en la base.
  const sig = await call('GET', '/practice/next?testId=m1', s.token);
  const q = sig.json.data;
  const previa = await call('POST', `/questions/${q.id}/answer`, s.token, { selected: 'A', elapsedMs: 5000 });
  assert.equal(previa.status, 201);
  const repetida = await call('POST', `/questions/${q.id}/answer`, s.token, { selected: 'A', elapsedMs: 5000 });
  assert.equal(repetida.status, 409, 'sin sessionId la repeticion se rechaza (el problema que se corrige)');

  // La practica vuelve a ofrecer esa misma pregunta.
  const page = await practicar(s, {
    routes: (p) => p.route(/\/api\/v1\/practice\/next/, (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ data: { ...q, progress: { current: 2, total: 10 } }, error: null, meta: {} }),
    })),
  });
  await page.goto(`${WEB}/practicar?testId=m1`);
  const body = await responderEnPantalla(page);
  assert.ok(body.sessionId);
  // Con sessionId nuevo el servidor la acepta: se ve el resultado, no un error ni la misma pregunta.
  await siguiente(page).waitFor({ timeout: 8000 });
  assert.equal(await page.getByText(/Algo salió mal|error/i).count(), 0);
});

// Prueba de rendimiento simple de GET /practice/next (RNF-13: bajo 300 ms).
//
//   npm run rendimiento                       # contra la API local (http://localhost:4100)
//   API_URL=http://localhost:4100 SOLICITUDES=100 npm run rendimiento
//
// Inicia sesion una vez y hace N solicitudes en serie, descartando las primeras
// (calentamiento: conexion, JIT y cache). Informa promedio, p50, p95 y maximo, y
// termina con codigo 1 si el p95 supera el limite.
//
// Variables (todas opcionales en local):
//   API_URL                  base de la API, sin /api/v1          (http://localhost:4100)
//   SOLICITUDES              solicitudes medidas                  (50)
//   CALENTAMIENTO            solicitudes descartadas              (3)
//   LIMITE_MS                limite del p95 en milisegundos       (300)
//   RENDIMIENTO_EMAIL        usuario de prueba con plan de pago   (local: camila@correo.cl)
//   RENDIMIENTO_PASSWORD     su contrasena                        (local: la del seed de ejemplo)
//
// Contra un servidor que NO es local (por ejemplo produccion) hay que pasar el usuario y
// la contrasena, y se limita a 30 solicitudes: cada una lee de Firestore y consume la cuota
// gratuita. Solo hace lecturas, salvo el inicio de sesion (que registra un token). Para
// superar el limite hay que declararlo: RENDIMIENTO_FORZAR=1.
import 'dotenv/config';

const API_URL = (process.env.API_URL || 'http://localhost:4100').replace(/\/+$/, '');
const BASE = `${API_URL}/api/v1`;
const N = Number(process.env.SOLICITUDES || 50);
const WARMUP = Number(process.env.CALENTAMIENTO || 3);
const LIMITE_MS = Number(process.env.LIMITE_MS || 300);
const esLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(API_URL);
const MAX_REMOTO = 30;

const email = process.env.RENDIMIENTO_EMAIL || (esLocal ? 'camila@correo.cl' : '');
// La contrasena del seed de ejemplo solo se asume en local; nunca se escribe contra un servidor real.
const password = process.env.RENDIMIENTO_PASSWORD || (esLocal ? 'demo1234' : '');

function salir(msg) { console.error(`[rendimiento] ${msg}`); process.exit(2); }

if (!Number.isInteger(N) || N < 1) salir('SOLICITUDES debe ser un entero positivo');
if (!esLocal) {
  if (!email || !password) salir('contra un servidor que no es local hay que definir RENDIMIENTO_EMAIL y RENDIMIENTO_PASSWORD');
  if (N > MAX_REMOTO && process.env.RENDIMIENTO_FORZAR !== '1') {
    salir(`contra ${API_URL} se permiten hasta ${MAX_REMOTO} solicitudes para cuidar la cuota gratuita de Firestore (RENDIMIENTO_FORZAR=1 para omitirlo)`);
  }
}

// Percentil por rango mas cercano sobre una lista ordenada ascendente.
export function percentil(ordenados, p) {
  if (!ordenados.length) return NaN;
  const rango = Math.ceil((p / 100) * ordenados.length);
  return ordenados[Math.min(ordenados.length, Math.max(1, rango)) - 1];
}

async function login() {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  }).catch((e) => salir(`no se pudo conectar con ${API_URL}: ${e.message}`));
  const json = await res.json().catch(() => null);
  const token = json?.data?.accessToken || json?.data?.tokens?.accessToken;
  if (!res.ok || !token) salir(`el inicio de sesion fallo (HTTP ${res.status}); revisa el usuario y la contrasena`);
  return token;
}

async function medir(token) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/practice/next`, { headers: { Authorization: `Bearer ${token}` } });
  await res.arrayBuffer();
  return { ms: performance.now() - t0, status: res.status };
}

const token = await login();
console.log(`[rendimiento] GET ${BASE}/practice/next · ${N} solicitudes (+${WARMUP} de calentamiento) · limite p95 ${LIMITE_MS} ms`);

for (let i = 0; i < WARMUP; i++) await medir(token);

const tiempos = [];
let errores = 0;
for (let i = 0; i < N; i++) {
  const r = await medir(token);
  if (r.status === 200) tiempos.push(r.ms); else errores++;
}

if (!tiempos.length) salir(`ninguna solicitud respondio 200 (errores: ${errores}); un usuario con plan de pago evita la cuota diaria`);

tiempos.sort((a, b) => a - b);
const promedio = tiempos.reduce((s, x) => s + x, 0) / tiempos.length;
const p95 = percentil(tiempos, 95);
const fmt = (x) => `${x.toFixed(1)} ms`;
console.log(`[rendimiento] correctas ${tiempos.length}/${N} · errores ${errores}`);
console.log(`[rendimiento] minimo ${fmt(tiempos[0])} · promedio ${fmt(promedio)} · p50 ${fmt(percentil(tiempos, 50))} · p95 ${fmt(p95)} · maximo ${fmt(tiempos[tiempos.length - 1])}`);

const cumple = p95 < LIMITE_MS && errores === 0;
console.log(`[rendimiento] ${cumple ? 'CUMPLE' : 'NO CUMPLE'}: p95 ${fmt(p95)} ${p95 < LIMITE_MS ? '<' : '>='} ${LIMITE_MS} ms${errores ? ` y hubo ${errores} errores` : ''}`);
process.exit(cumple ? 0 : 1);

// Guardado del documento del alumno sin perder actualizaciones.
//
// Antes, cada ruta leia el usuario al inicio de la peticion y al final reescribia
// el documento completo. Dos peticiones del mismo alumno a la vez (app y web, o un
// reintento) se pisaban: una medalla o un incremento de cuota se perdia, y un
// cambio de ajustes podia borrar una medalla recien ganada.
//
// Ahora el middleware guarda una copia del usuario tal como se leyo (track). Al
// guardar (saveUser), una transaccion relee el documento y aplica solo lo que la
// peticion cambio:
// - medals: la diferencia de cada nivel se suma a lo que hay en la base;
// - quota.used y giftUsed: igual, respetando el cambio de dia (reinicio);
// - el resto de los campos cambiados se escriben tal cual; los no tocados no se escriben.
// Si al combinar algun nivel de medallas queda negativo (dos gastos a la vez) o se
// superan los regalos del dia, no se guarda nada y se responde 422.
import { COL, set, transact } from '../data/repo.js';

const SNAP = Symbol('userSnapshot');
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MAX_GIFTS = 10;

export class UserConflict extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// Recuerda el estado leido del usuario para guardar despues solo lo que cambie.
export function track(u) {
  if (u) Object.defineProperty(u, SNAP, { value: clone(u), configurable: true, writable: true, enumerable: false });
  return u;
}

// Contador diario: cuanto sumo la peticion (respecto de lo que leyo) sobre lo que hay hoy en la base.
function dayCounter(snapDay, snapUsed, myDay, myUsed, freshDay, freshUsed) {
  const delta = (myUsed || 0) - (myDay === snapDay ? (snapUsed || 0) : 0);
  const base = freshDay === myDay ? (freshUsed || 0) : 0;
  return Math.max(0, base + delta);
}

// Guarda los cambios del usuario. onlyIf(fresh) permite exigir una condicion sobre
// el documento actual: devuelve 'skip' (no guardar, saveUser devuelve null), un
// UserConflict (se lanza) o cualquier otro valor para continuar.
export async function saveUser(u, { onlyIf } = {}) {
  const snap = u[SNAP];
  if (!snap) { await set(COL.users, u.id, clone(u)); track(u); return u; }
  // Sin cambios no hay nada que escribir (por ejemplo, GET /me con la cuota del dia ya iniciada).
  if (same(snap, u) && !onlyIf) return u;
  let skipped = false;
  let conflict = null;
  const merged = await transact(COL.users, u.id, (fresh) => {
    skipped = false; conflict = null;
    if (!fresh) { conflict = new UserConflict(404, 'NOT_FOUND', 'El usuario ya no existe'); return null; }
    if (onlyIf) {
      const r = onlyIf(fresh);
      if (r === 'skip') { skipped = true; return fresh; }
      if (r instanceof Error) { conflict = r; return fresh; }
    }
    const next = clone(fresh);
    for (const k of new Set([...Object.keys(snap), ...Object.keys(u)])) {
      if (k === 'id' || k === 'giftDay' || k === 'giftUsed' || same(snap[k], u[k])) continue;
      if (k === 'medals') {
        next.medals = { ...(fresh.medals || {}) };
        for (const t of new Set([...Object.keys(snap.medals || {}), ...Object.keys(u.medals || {})])) {
          const d = (u.medals?.[t] || 0) - (snap.medals?.[t] || 0);
          if (d) next.medals[t] = (next.medals[t] || 0) + d;
        }
      } else if (k === 'quota') {
        next.quota = { ...u.quota, used: dayCounter(snap.quota?.day, snap.quota?.used, u.quota?.day, u.quota?.used, fresh.quota?.day, fresh.quota?.used) };
      } else if (u[k] === undefined) {
        delete next[k];
      } else {
        next[k] = clone(u[k]);
      }
    }
    if (!same(snap.giftDay, u.giftDay) || !same(snap.giftUsed, u.giftUsed)) {
      next.giftDay = u.giftDay;
      next.giftUsed = dayCounter(snap.giftDay, snap.giftUsed, u.giftDay, u.giftUsed, fresh.giftDay, fresh.giftUsed);
      if (next.giftUsed > MAX_GIFTS) { conflict = new UserConflict(422, 'DAILY_GIFT_LIMIT', 'Se supero el limite de 10 regalos diarios'); return fresh; }
    }
    if (Object.values(next.medals || {}).some((n) => n < 0)) {
      conflict = new UserConflict(422, 'INSUFFICIENT_MEDALS', 'No tienes suficientes medallas');
      return fresh;
    }
    return next;
  });
  if (conflict) throw conflict;
  // El objeto de la peticion queda con el estado combinado (lo que se responde).
  for (const k of Object.keys(u)) if (!(k in merged)) delete u[k];
  Object.assign(u, merged);
  track(u);
  return skipped ? null : u;
}

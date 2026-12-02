// Sesiones con rotacion del token de renovacion.
//
// Cada token de renovacion emitido se registra en la coleccion refreshTokens con
// su jti. Al renovar, el token usado queda marcado y se emite otro de la misma
// familia. Si alguien presenta un token ya usado (por ejemplo, uno robado que el
// alumno ya renovo), se revoca la familia completa: el ladron y el alumno quedan
// fuera y el alumno vuelve a iniciar sesion.
//
// Margen de reutilizacion: dos renovaciones casi simultaneas con el mismo token
// (dos pestanas, o dos peticiones que vencen a la vez) son una carrera inocente.
// Dentro de REUSE_GRACE_MS la segunda recibe 401 sin revocar la familia; despues,
// se trata como robo.
import { randomUUID } from 'crypto';
import { COL, get, set, query, patch, transact } from '../data/repo.js';
import { signAccess, signRefresh, verifyRefresh, accessTtl, refreshTtl } from './jwt.js';

export const REUSE_GRACE_MS = 30 * 1000;
const newId = () => randomUUID().replace(/-/g, '');

async function emit(user, fam, now = Date.now()) {
  const jti = newId();
  await set(COL.refreshTokens, jti, {
    userId: user.id, family: fam, createdAt: new Date(now).toISOString(),
    // Fecha para una politica TTL de Firestore que borre los registros vencidos.
    expiresAt: new Date(now + refreshTtl * 1000), usedAt: null, revokedAt: null, replacedBy: null,
  });
  return signRefresh(user, { jti, fam });
}

// Tokens de una sesion nueva (registro, login, login social).
export async function issueSession(user) {
  return { accessToken: signAccess(user), refreshToken: await emit(user, newId()) };
}

export async function revokeFamily(fam, now = Date.now()) {
  const at = new Date(now).toISOString();
  const rows = await query(COL.refreshTokens, [['family', '==', fam]]);
  await Promise.all(rows.filter((r) => !r.revokedAt).map((r) => patch(COL.refreshTokens, r.id, { revokedAt: at })));
}

// Cierra todas las sesiones del alumno (cambio de contrasena).
export async function revokeAllForUser(userId, now = Date.now()) {
  const at = new Date(now).toISOString();
  const rows = await query(COL.refreshTokens, [['userId', '==', userId]]);
  await Promise.all(rows.filter((r) => !r.revokedAt).map((r) => patch(COL.refreshTokens, r.id, { revokedAt: at })));
}

// Renueva la sesion. Devuelve { ok: true, user, tokens } o { ok: false, status, code, message }.
export async function rotate(refreshToken, now = Date.now()) {
  const v = verifyRefresh(refreshToken);
  if (!v) return { ok: false, status: 401, code: 'REFRESH_TOKEN_INVALID', message: 'El refresh token es invalido' };
  if (v.expired) return { ok: false, status: 401, code: 'REFRESH_TOKEN_EXPIRED', message: 'El refresh token expiro; inicia sesion de nuevo' };
  const { sub, jti, fam } = v.payload;
  // Tokens emitidos antes de la rotacion (sin jti): no se pueden rastrear, se piden de nuevo.
  if (!jti || !fam) return { ok: false, status: 401, code: 'REFRESH_TOKEN_INVALID', message: 'El refresh token es invalido; inicia sesion de nuevo' };

  // Marca el token como usado de forma atomica: de dos renovaciones simultaneas,
  // solo una lo encuentra sin usar.
  let estado = 'invalid';
  await transact(COL.refreshTokens, jti, (doc) => {
    if (!doc || doc.userId !== sub || doc.family !== fam) { estado = 'invalid'; return doc; }
    if (doc.revokedAt) { estado = 'revoked'; return doc; }
    if (doc.usedAt) { estado = now - Date.parse(doc.usedAt) <= REUSE_GRACE_MS ? 'race' : 'reused'; return doc; }
    estado = 'fresh';
    return { ...doc, usedAt: new Date(now).toISOString() };
  });
  if (estado === 'reused') {
    await revokeFamily(fam, now);
    return { ok: false, status: 401, code: 'REFRESH_TOKEN_REUSED', message: 'La sesion se cerro por seguridad; inicia sesion de nuevo' };
  }
  if (estado !== 'fresh') {
    return { ok: false, status: 401, code: 'REFRESH_TOKEN_INVALID', message: estado === 'revoked' ? 'La sesion fue cerrada; inicia sesion de nuevo' : 'El refresh token es invalido' };
  }
  const user = await get(COL.users, sub);
  if (!user) return { ok: false, status: 401, code: 'REFRESH_TOKEN_INVALID', message: 'Usuario no encontrado' };
  if (user.state === 'suspended') {
    await revokeFamily(fam, now);
    return { ok: false, status: 403, code: 'ACCOUNT_SUSPENDED', message: 'La cuenta esta suspendida' };
  }
  const next = await emit(user, fam, now);
  await patch(COL.refreshTokens, jti, { replacedBy: verifyRefresh(next).payload.jti });
  return { ok: true, user, tokens: { accessToken: signAccess(user), refreshToken: next, expiresIn: accessTtl } };
}

// Cierre de sesion: revoca la familia del token entregado, aunque este vencido.
// Solo si el token pertenece al alumno autenticado. Devuelve true si revoco algo.
export async function logoutToken(refreshToken, userId, now = Date.now()) {
  const v = refreshToken ? verifyRefresh(refreshToken) : null;
  if (!v || v.payload.sub !== userId || !v.payload.fam) return false;
  await revokeFamily(v.payload.fam, now);
  return true;
}

import jwt from 'jsonwebtoken';

// En produccion el secreto es obligatorio: con el valor por defecto (publico en
// el repositorio) cualquiera podria firmar tokens validos para cualquier usuario.
const PLACEHOLDERS = ['dev-secret', 'cambia-esto-en-produccion'];
function resolveSecret() {
  const s = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!s || PLACEHOLDERS.includes(s) || s.length < 32) {
      throw new Error('JWT_SECRET falta, es un valor de ejemplo o tiene menos de 32 caracteres (ver .env.example)');
    }
    return s;
  }
  if (!s) console.warn('[jwt] JWT_SECRET no definido: se usa un secreto de desarrollo. No usar asi en produccion.');
  return s || 'dev-secret';
}
const SECRET = resolveSecret();
// Se fija el algoritmo: sin `algorithms`, jsonwebtoken acepta cualquier HS* firmado con el secreto.
const ALG = 'HS256';
const ACCESS_TTL = Number(process.env.JWT_ACCESS_TTL || 900);
const REFRESH_TTL = Number(process.env.JWT_REFRESH_TTL || 2592000);
// Token corto que acredita "este telefono fue verificado"; se canjea en
// /auth/register, /auth/social o PATCH /me/phone.
const PHONE_TTL = Number(process.env.JWT_PHONE_TTL || 900);

export function signAccess(user) {
  return jwt.sign(
    { sub: user.id, name: user.name, role: user.role || 'student', plan: user.plan || 'free', typ: 'access' },
    SECRET, { algorithm: ALG, expiresIn: ACCESS_TTL });
}
// El token de renovacion lleva un id unico (jti) y la familia (fam) a la que
// pertenece: cada inicio de sesion abre una familia y cada renovacion emite un
// token nuevo de la misma familia (ver lib/sessions.js).
export function signRefresh(user, { jti, fam }) {
  return jwt.sign({ sub: user.id, typ: 'refresh', jti, fam }, SECRET, { algorithm: ALG, expiresIn: REFRESH_TTL });
}
// Verifica un token de renovacion. Devuelve { payload, expired } o null si la
// firma no es valida o no es de tipo refresh. Con expired=true el payload viene
// igual (sirve para cerrar sesion con un token vencido).
export function verifyRefresh(token) {
  try {
    const payload = jwt.verify(token, SECRET, { algorithms: [ALG] });
    return payload.typ === 'refresh' ? { payload, expired: false } : null;
  } catch (e) {
    if (e.name !== 'TokenExpiredError') return null;
    const payload = jwt.verify(token, SECRET, { algorithms: [ALG], ignoreExpiration: true });
    return payload.typ === 'refresh' ? { payload, expired: true } : null;
  }
}
export function signPhone({ phone, country, language, firebaseUid, provider }) {
  return jwt.sign(
    { sub: phone, country, language, firebaseUid, provider, typ: 'phone' },
    SECRET, { algorithm: ALG, expiresIn: PHONE_TTL });
}
// Devuelve el payload del phoneToken o null si es invalido/expirado o no es de tipo phone.
export function verifyPhone(token) {
  try {
    const payload = jwt.verify(token, SECRET, { algorithms: [ALG] });
    return payload.typ === 'phone' ? payload : null;
  } catch {
    return null;
  }
}
export function verify(token) { return jwt.verify(token, SECRET, { algorithms: [ALG] }); }
export const accessTtl = ACCESS_TTL;
export const refreshTtl = REFRESH_TTL;
export const phoneTtl = PHONE_TTL;

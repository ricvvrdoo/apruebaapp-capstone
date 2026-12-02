import { TEST_SECRET, makeUser } from './setup.js';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jsonwebtoken from 'jsonwebtoken';
import { COL, get, set, reset } from '../src/data/repo.js';
import { verifyRefresh, verify } from '../src/lib/jwt.js';
import { issueSession, rotate, logoutToken, revokeAllForUser, REUSE_GRACE_MS } from '../src/lib/sessions.js';

let user;
beforeEach(async () => {
  await reset({});
  user = makeUser();
  await set(COL.users, user.id, user);
});

const jtiOf = (token) => verifyRefresh(token).payload.jti;
const famOf = (token) => verifyRefresh(token).payload.fam;

describe('issueSession (inicio de sesion)', () => {
  it('entrega un token de acceso y uno de renovacion', async () => {
    const s = await issueSession(user);
    assert.equal(verify(s.accessToken).typ, 'access');
    assert.equal(verifyRefresh(s.refreshToken).payload.typ, 'refresh');
  });

  it('registra el jti del token de renovacion, sin usar ni revocar', async () => {
    const s = await issueSession(user);
    const doc = await get(COL.refreshTokens, jtiOf(s.refreshToken));
    assert.equal(doc.userId, user.id);
    assert.equal(doc.family, famOf(s.refreshToken));
    assert.equal(doc.usedAt, null);
    assert.equal(doc.revokedAt, null);
  });

  it('cada inicio de sesion abre una familia distinta', async () => {
    const a = await issueSession(user);
    const b = await issueSession(user);
    assert.notEqual(famOf(a.refreshToken), famOf(b.refreshToken));
  });
});

describe('rotate (renovacion con rotacion)', () => {
  it('emite tokens nuevos de la misma familia y marca el anterior como usado', async () => {
    const s = await issueSession(user);
    const now = Date.now();
    const r = await rotate(s.refreshToken, now);
    assert.equal(r.ok, true);
    assert.notEqual(r.tokens.refreshToken, s.refreshToken);
    assert.equal(famOf(r.tokens.refreshToken), famOf(s.refreshToken));
    assert.equal(r.tokens.expiresIn, 900);
    assert.equal(r.user.id, user.id);

    const viejo = await get(COL.refreshTokens, jtiOf(s.refreshToken));
    assert.equal(viejo.usedAt, new Date(now).toISOString());
    assert.equal(viejo.replacedBy, jtiOf(r.tokens.refreshToken));
  });

  it('el token nuevo tambien se puede renovar (cadena de renovaciones)', async () => {
    const s = await issueSession(user);
    const r1 = await rotate(s.refreshToken);
    const r2 = await rotate(r1.tokens.refreshToken);
    assert.equal(r2.ok, true);
  });

  it('rechaza un token que no es un JWT', async () => {
    const r = await rotate('basura');
    assert.equal(r.ok, false);
    assert.equal(r.status, 401);
    assert.equal(r.code, 'REFRESH_TOKEN_INVALID');
  });

  it('rechaza un token de acceso usado como renovacion', async () => {
    const s = await issueSession(user);
    assert.equal((await rotate(s.accessToken)).code, 'REFRESH_TOKEN_INVALID');
  });

  it('informa cuando el token de renovacion vencio', async () => {
    const vencido = jsonwebtoken.sign({ sub: user.id, typ: 'refresh', jti: 'a', fam: 'f' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    const r = await rotate(vencido);
    assert.equal(r.status, 401);
    assert.equal(r.code, 'REFRESH_TOKEN_EXPIRED');
  });

  it('rechaza tokens emitidos antes de la rotacion (sin jti ni familia)', async () => {
    const viejo = jsonwebtoken.sign({ sub: user.id, typ: 'refresh' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: 600 });
    assert.equal((await rotate(viejo)).code, 'REFRESH_TOKEN_INVALID');
  });

  it('rechaza un token firmado correctamente pero que no esta registrado', async () => {
    const huerfano = jsonwebtoken.sign({ sub: user.id, typ: 'refresh', jti: 'noexiste', fam: 'f' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: 600 });
    assert.equal((await rotate(huerfano)).code, 'REFRESH_TOKEN_INVALID');
  });

  it('rechaza si el usuario del token ya no existe', async () => {
    const s = await issueSession(user);
    await reset({ [COL.refreshTokens]: { [jtiOf(s.refreshToken)]: await get(COL.refreshTokens, jtiOf(s.refreshToken)) } });
    const r = await rotate(s.refreshToken);
    assert.equal(r.status, 401);
    assert.equal(r.code, 'REFRESH_TOKEN_INVALID');
  });

  it('una cuenta suspendida recibe 403 y pierde la sesion completa', async () => {
    const s = await issueSession(user);
    await set(COL.users, user.id, { ...user, state: 'suspended' });
    const r = await rotate(s.refreshToken);
    assert.equal(r.status, 403);
    assert.equal(r.code, 'ACCOUNT_SUSPENDED');
    const doc = await get(COL.refreshTokens, jtiOf(s.refreshToken));
    assert.ok(doc.revokedAt, 'la familia debe quedar revocada');
  });
});

describe('reuso de tokens de renovacion', () => {
  it('dentro del margen se trata como carrera inocente: 401 sin revocar la familia', async () => {
    const s = await issueSession(user);
    const t0 = Date.now();
    const primera = await rotate(s.refreshToken, t0);
    const segunda = await rotate(s.refreshToken, t0 + REUSE_GRACE_MS - 1000);
    assert.equal(segunda.status, 401);
    assert.equal(segunda.code, 'REFRESH_TOKEN_INVALID');
    // La sesion legitima sigue viva: el token que se emitio en la primera renovacion funciona.
    assert.equal((await rotate(primera.tokens.refreshToken, t0 + 2000)).ok, true);
  });

  it('pasado el margen se considera robo y se revoca toda la familia', async () => {
    const s = await issueSession(user);
    const t0 = Date.now();
    const primera = await rotate(s.refreshToken, t0);
    const robo = await rotate(s.refreshToken, t0 + REUSE_GRACE_MS + 1000);
    assert.equal(robo.status, 401);
    assert.equal(robo.code, 'REFRESH_TOKEN_REUSED');
    // El alumno tambien queda fuera: debe volver a iniciar sesion.
    const alumno = await rotate(primera.tokens.refreshToken, t0 + REUSE_GRACE_MS + 2000);
    assert.equal(alumno.ok, false);
    assert.equal(alumno.code, 'REFRESH_TOKEN_INVALID');
  });

  it('la revocacion de una familia no afecta a otras sesiones del alumno', async () => {
    const a = await issueSession(user);
    const b = await issueSession(user);
    const t0 = Date.now();
    await rotate(a.refreshToken, t0);
    await rotate(a.refreshToken, t0 + REUSE_GRACE_MS + 1000); // revoca la familia de "a"
    assert.equal((await rotate(b.refreshToken, t0 + 5000)).ok, true);
  });
});

describe('logoutToken (cierre de sesion)', () => {
  it('revoca la familia y el token deja de servir', async () => {
    const s = await issueSession(user);
    assert.equal(await logoutToken(s.refreshToken, user.id), true);
    const r = await rotate(s.refreshToken);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'REFRESH_TOKEN_INVALID');
  });

  it('revoca tambien los tokens que salieron de renovaciones anteriores', async () => {
    const s = await issueSession(user);
    const r1 = await rotate(s.refreshToken);
    await logoutToken(r1.tokens.refreshToken, user.id);
    assert.equal((await rotate(r1.tokens.refreshToken)).ok, false);
  });

  it('funciona aunque el token ya haya vencido', async () => {
    const s = await issueSession(user);
    const vencido = jsonwebtoken.sign({ sub: user.id, typ: 'refresh', jti: 'x', fam: famOf(s.refreshToken) }, TEST_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    assert.equal(await logoutToken(vencido, user.id), true);
    assert.equal((await rotate(s.refreshToken)).ok, false);
  });

  it('no revoca si el token pertenece a otro alumno', async () => {
    const s = await issueSession(user);
    assert.equal(await logoutToken(s.refreshToken, 'otro_usuario'), false);
    assert.equal((await rotate(s.refreshToken)).ok, true);
  });

  it('no hace nada sin token o con un token invalido', async () => {
    assert.equal(await logoutToken(undefined, user.id), false);
    assert.equal(await logoutToken('basura', user.id), false);
  });
});

describe('revokeAllForUser (cambio de contrasena)', () => {
  it('cierra todas las sesiones del alumno y deja las de otros', async () => {
    const otro = makeUser({ id: 'usr_otro', email: 'otro@correo.cl' });
    await set(COL.users, otro.id, otro);
    const a = await issueSession(user);
    const b = await issueSession(user);
    const c = await issueSession(otro);
    await revokeAllForUser(user.id);
    assert.equal((await rotate(a.refreshToken)).ok, false);
    assert.equal((await rotate(b.refreshToken)).ok, false);
    assert.equal((await rotate(c.refreshToken)).ok, true);
  });
});

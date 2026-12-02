import { makeUser, mockRes } from './setup.js';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { COL, get, set, reset } from '../src/data/repo.js';
import { signAccess, signRefresh } from '../src/lib/jwt.js';
import { authRequired } from '../src/middleware/auth.js';
import { premiumRequired, isPremium } from '../src/middleware/premium.js';
import { saveUser } from '../src/lib/userStore.js';

async function ejecutar(mw, req) {
  const res = mockRes();
  let llamoNext = false;
  await mw(req, res, () => { llamoNext = true; });
  return { res, llamoNext };
}
const conToken = (token) => ({ headers: { authorization: `Bearer ${token}` } });

describe('authRequired', () => {
  let user;
  beforeEach(async () => {
    await reset({});
    user = makeUser();
    await set(COL.users, user.id, user);
  });

  it('sin cabecera Authorization responde 401 AUTH_REQUIRED', async () => {
    const { res, llamoNext } = await ejecutar(authRequired, { headers: {} });
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
    assert.equal(llamoNext, false);
  });

  it('con un esquema distinto de Bearer responde 401 AUTH_REQUIRED', async () => {
    const { res } = await ejecutar(authRequired, { headers: { authorization: `Basic ${signAccess(user)}` } });
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
  });

  it('con un token que no es JWT responde 401 AUTH_INVALID', async () => {
    const { res, llamoNext } = await ejecutar(authRequired, conToken('basura'));
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_INVALID');
    assert.equal(llamoNext, false);
  });

  it('rechaza un token de renovacion usado como acceso', async () => {
    const refresh = signRefresh(user, { jti: 'j', fam: 'f' });
    const { res, llamoNext } = await ejecutar(authRequired, conToken(refresh));
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_INVALID');
    assert.equal(llamoNext, false);
  });

  it('rechaza un token valido de un usuario que ya no existe', async () => {
    const { res } = await ejecutar(authRequired, conToken(signAccess({ id: 'fantasma', name: 'X' })));
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_INVALID');
  });

  it('una cuenta suspendida recibe 403 ACCOUNT_SUSPENDED', async () => {
    await set(COL.users, user.id, { ...user, state: 'suspended' });
    const { res, llamoNext } = await ejecutar(authRequired, conToken(signAccess(user)));
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error.code, 'ACCOUNT_SUSPENDED');
    assert.equal(llamoNext, false);
  });

  it('con un token valido deja pasar y adjunta el usuario de la base', async () => {
    const req = conToken(signAccess(user));
    const { res, llamoNext } = await ejecutar(authRequired, req);
    assert.equal(llamoNext, true);
    assert.equal(res.body, undefined);
    assert.equal(req.user.id, user.id);
    assert.equal(req.user.email, user.email);
  });

  it('el usuario adjunto queda con seguimiento para guardar solo sus cambios', async () => {
    const req = conToken(signAccess(user));
    await ejecutar(authRequired, req);
    // Otra peticion gana una medalla mientras esta cambia un ajuste.
    await set(COL.users, user.id, { ...user, medals: { ...user.medals, bronze: 4 } });
    req.user.theme = 'dark';
    await saveUser(req.user);
    const db = await get(COL.users, user.id);
    assert.equal(db.medals.bronze, 4);
    assert.equal(db.theme, 'dark');
  });
});

describe('premiumRequired', () => {
  it('sin usuario autenticado responde 401', async () => {
    const { res, llamoNext } = await ejecutar(premiumRequired, {});
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
    assert.equal(llamoNext, false);
  });

  it('el plan free recibe 403 PLAN_REQUIRED e indica los planes disponibles', async () => {
    const { res, llamoNext } = await ejecutar(premiumRequired, { user: { plan: 'free' } });
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error.code, 'PLAN_REQUIRED');
    assert.deepEqual(res.body.error.details, [{ upgradeTo: ['uni', 'all'] }]);
    assert.equal(llamoNext, false);
  });

  it('un usuario sin plan definido se trata como gratuito', async () => {
    const { res } = await ejecutar(premiumRequired, { user: {} });
    assert.equal(res.statusCode, 403);
  });

  it('los planes de pago pasan', async () => {
    for (const plan of ['uni', 'all']) {
      const { res, llamoNext } = await ejecutar(premiumRequired, { user: { plan } });
      assert.equal(llamoNext, true, `el plan ${plan} deberia pasar`);
      assert.equal(res.body, undefined);
    }
  });
});

describe('isPremium', () => {
  it('es verdadero solo para planes de pago', () => {
    assert.equal(isPremium({ plan: 'uni' }), true);
    assert.equal(isPremium({ plan: 'all' }), true);
    assert.equal(isPremium({ plan: 'free' }), false);
    assert.equal(isPremium({}), false);
    assert.equal(isPremium(null), false);
    assert.equal(isPremium(undefined), false);
  });
});

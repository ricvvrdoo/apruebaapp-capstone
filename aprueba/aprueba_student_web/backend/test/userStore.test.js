import { makeUser } from './setup.js';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { COL, get, set, reset } from '../src/data/repo.js';
import { track, saveUser, UserConflict } from '../src/lib/userStore.js';

const DAY = '2026-12-02';
let base;

// Dos peticiones simultaneas del mismo alumno: cada una lee su propia copia.
async function leer() { return track(await get(COL.users, base.id)); }

beforeEach(async () => {
  await reset({});
  base = makeUser({
    medals: { bronze: 10, silver: 0, gold: 0, diamond: 0, platinum: 0 },
    quota: { day: DAY, used: 5 },
    giftDay: DAY, giftUsed: 0,
    theme: 'light',
  });
  await set(COL.users, base.id, base);
});

describe('saveUser: peticiones simultaneas', () => {
  it('un cambio de ajustes no borra la medalla que ganaba otra peticion', async () => {
    const a = await leer();
    const b = await leer();
    a.medals.bronze += 3;
    await saveUser(a);
    b.theme = 'dark';
    await saveUser(b);

    const db = await get(COL.users, base.id);
    assert.equal(db.medals.bronze, 13);
    assert.equal(db.theme, 'dark');
  });

  it('las medallas ganadas a la vez se suman en vez de pisarse', async () => {
    const a = await leer();
    const b = await leer();
    a.medals.bronze += 2;
    b.medals.bronze += 2;
    await saveUser(a);
    await saveUser(b);
    assert.equal((await get(COL.users, base.id)).medals.bronze, 14);
  });

  it('cada nivel de medallas se combina por separado', async () => {
    const a = await leer();
    const b = await leer();
    a.medals.bronze -= 5;
    a.medals.silver += 1;
    b.medals.gold += 1;
    await saveUser(a);
    await saveUser(b);
    const m = (await get(COL.users, base.id)).medals;
    assert.deepEqual([m.bronze, m.silver, m.gold], [5, 1, 1]);
  });

  it('la cuota usada se suma entre peticiones del mismo dia', async () => {
    const a = await leer();
    const b = await leer();
    a.quota.used += 1;
    b.quota.used += 1;
    await saveUser(a);
    await saveUser(b);
    const q = (await get(COL.users, base.id)).quota;
    assert.equal(q.used, 7);
    assert.equal(q.day, DAY);
  });

  it('despues de guardar, el objeto de la peticion refleja el estado combinado', async () => {
    const a = await leer();
    const b = await leer();
    a.medals.bronze += 4;
    await saveUser(a);
    b.medals.bronze += 1;
    await saveUser(b);
    assert.equal(b.medals.bronze, 15);
  });

  it('un segundo guardado del mismo objeto no repite el cambio', async () => {
    const a = await leer();
    a.medals.bronze += 2;
    await saveUser(a);
    await saveUser(a);
    assert.equal((await get(COL.users, base.id)).medals.bronze, 12);
  });
});

describe('saveUser: limites', () => {
  it('rechaza con 422 si dos gastos a la vez dejarian un saldo negativo, sin guardar nada', async () => {
    const a = await leer();
    const b = await leer();
    a.medals.bronze -= 10;
    b.medals.bronze -= 10;
    await saveUser(a);
    await assert.rejects(saveUser(b), (e) => {
      assert.ok(e instanceof UserConflict);
      assert.equal(e.status, 422);
      assert.equal(e.code, 'INSUFFICIENT_MEDALS');
      return true;
    });
    assert.equal((await get(COL.users, base.id)).medals.bronze, 0);
  });

  it('rechaza con 422 si los regalos del dia superan 10', async () => {
    const a = await leer();
    const b = await leer();
    a.giftUsed = 6;
    b.giftUsed = 6;
    await saveUser(a);
    await assert.rejects(saveUser(b), { status: 422, code: 'DAILY_GIFT_LIMIT' });
    assert.equal((await get(COL.users, base.id)).giftUsed, 6);
  });

  it('permite llegar justo a 10 regalos', async () => {
    const a = await leer();
    a.giftUsed = 10;
    await saveUser(a);
    assert.equal((await get(COL.users, base.id)).giftUsed, 10);
  });
});

describe('saveUser: opciones y casos borde', () => {
  it('onlyIf devolviendo "skip" no guarda y devuelve null', async () => {
    const a = await leer();
    a.medals.bronze += 5;
    assert.equal(await saveUser(a, { onlyIf: () => 'skip' }), null);
    assert.equal((await get(COL.users, base.id)).medals.bronze, 10);
  });

  it('onlyIf devolviendo un error lo lanza y no guarda', async () => {
    const a = await leer();
    a.medals.bronze += 5;
    const error = new UserConflict(409, 'YA_HECHO', 'ya se hizo');
    await assert.rejects(saveUser(a, { onlyIf: () => error }), { code: 'YA_HECHO', status: 409 });
    assert.equal((await get(COL.users, base.id)).medals.bronze, 10);
  });

  it('onlyIf recibe el documento actual de la base, no el leido al inicio', async () => {
    const a = await leer();
    const b = await leer();
    b.medals.bronze += 7;
    await saveUser(b);
    a.theme = 'dark';
    let visto;
    await saveUser(a, { onlyIf: (fresh) => { visto = fresh.medals.bronze; } });
    assert.equal(visto, 17);
  });

  it('un campo eliminado en la peticion se elimina de la base', async () => {
    await set(COL.users, base.id, { ...base, school: 'Liceo 1' });
    const a = await leer();
    delete a.school;
    await saveUser(a);
    assert.equal('school' in (await get(COL.users, base.id)), false);
  });

  it('sin cambios no escribe nada y devuelve el mismo objeto', async () => {
    const a = await leer();
    assert.equal(await saveUser(a), a);
  });

  it('un usuario sin seguimiento (track) se guarda completo', async () => {
    const nuevo = makeUser({ id: 'usr_nuevo', email: 'nuevo@correo.cl' });
    await saveUser(nuevo);
    assert.equal((await get(COL.users, 'usr_nuevo')).email, 'nuevo@correo.cl');
  });

  it('responde 404 si el usuario fue eliminado mientras tanto', async () => {
    const a = await leer();
    a.theme = 'dark';
    await reset({});
    await assert.rejects(saveUser(a), { status: 404, code: 'NOT_FOUND' });
  });

  it('track no agrega propiedades visibles al usuario', async () => {
    const a = await leer();
    assert.equal(Object.keys(a).includes('Symbol(userSnapshot)'), false);
    assert.equal(JSON.stringify(a).includes('userSnapshot'), false);
  });
});

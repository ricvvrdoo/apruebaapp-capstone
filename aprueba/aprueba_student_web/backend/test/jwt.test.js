import { TEST_SECRET } from './setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jsonwebtoken from 'jsonwebtoken';
import {
  signAccess, signRefresh, signPhone, verify, verifyRefresh, verifyPhone,
  accessTtl, refreshTtl, phoneTtl,
} from '../src/lib/jwt.js';

const user = { id: 'usr_1', name: 'Camila', plan: 'all', role: 'student' };

describe('token de acceso', () => {
  it('lleva el usuario, el plan y el tipo access', () => {
    const p = verify(signAccess(user));
    assert.equal(p.sub, 'usr_1');
    assert.equal(p.name, 'Camila');
    assert.equal(p.plan, 'all');
    assert.equal(p.role, 'student');
    assert.equal(p.typ, 'access');
  });

  it('asume rol student y plan free cuando el usuario no los trae', () => {
    const p = verify(signAccess({ id: 'usr_2', name: 'Juan' }));
    assert.equal(p.role, 'student');
    assert.equal(p.plan, 'free');
  });

  it('vence segun JWT_ACCESS_TTL (15 minutos por defecto)', () => {
    assert.equal(accessTtl, 900);
    const p = verify(signAccess(user));
    assert.equal(p.exp - p.iat, 900);
  });

  it('rechaza un token firmado con otro secreto', () => {
    const falso = jsonwebtoken.sign({ sub: 'usr_1', typ: 'access' }, 'otro-secreto-distinto', { algorithm: 'HS256' });
    assert.throws(() => verify(falso));
  });

  it('rechaza un token vencido', () => {
    const vencido = jsonwebtoken.sign({ sub: 'usr_1', typ: 'access' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    assert.throws(() => verify(vencido), { name: 'TokenExpiredError' });
  });

  it('rechaza otro algoritmo aunque este firmado con el secreto correcto', () => {
    const hs512 = jsonwebtoken.sign({ sub: 'usr_1', typ: 'access' }, TEST_SECRET, { algorithm: 'HS512' });
    assert.throws(() => verify(hs512), { name: 'JsonWebTokenError' });
  });

  it('rechaza un token sin firma (alg none)', () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const sinFirma = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'usr_1', typ: 'access' })}.`;
    assert.throws(() => verify(sinFirma));
  });
});

describe('token de renovacion', () => {
  it('lleva jti y familia, y vence a los 30 dias por defecto', () => {
    assert.equal(refreshTtl, 2592000);
    const r = verifyRefresh(signRefresh(user, { jti: 'abc', fam: 'fam1' }));
    assert.equal(r.expired, false);
    assert.equal(r.payload.sub, 'usr_1');
    assert.equal(r.payload.typ, 'refresh');
    assert.equal(r.payload.jti, 'abc');
    assert.equal(r.payload.fam, 'fam1');
    assert.equal(r.payload.exp - r.payload.iat, 2592000);
  });

  it('distingue un token vencido de uno invalido', () => {
    const vencido = jsonwebtoken.sign({ sub: 'usr_1', typ: 'refresh', jti: 'a', fam: 'f' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    const r = verifyRefresh(vencido);
    assert.equal(r.expired, true);
    assert.equal(r.payload.fam, 'f');
    assert.equal(verifyRefresh('esto-no-es-un-token'), null);
  });

  it('rechaza un token de acceso presentado como renovacion', () => {
    assert.equal(verifyRefresh(signAccess(user)), null);
  });

  it('rechaza un token vencido que ademas no es de tipo refresh', () => {
    const vencido = jsonwebtoken.sign({ sub: 'usr_1', typ: 'access' }, TEST_SECRET, { algorithm: 'HS256', expiresIn: -10 });
    assert.equal(verifyRefresh(vencido), null);
  });

  it('rechaza otro secreto y otro algoritmo', () => {
    const ajeno = jsonwebtoken.sign({ sub: 'usr_1', typ: 'refresh' }, 'otro-secreto', { algorithm: 'HS256' });
    const hs512 = jsonwebtoken.sign({ sub: 'usr_1', typ: 'refresh' }, TEST_SECRET, { algorithm: 'HS512' });
    assert.equal(verifyRefresh(ajeno), null);
    assert.equal(verifyRefresh(hs512), null);
  });
});

describe('token de telefono', () => {
  const datos = { phone: '+56912345678', country: 'CL', language: 'es', firebaseUid: 'uid1', provider: 'phone' };

  it('acredita el telefono verificado y vence a los 15 minutos', () => {
    assert.equal(phoneTtl, 900);
    const p = verifyPhone(signPhone(datos));
    assert.equal(p.sub, '+56912345678');
    assert.equal(p.typ, 'phone');
    assert.equal(p.country, 'CL');
  });

  it('devuelve null para tokens de otro tipo o invalidos', () => {
    assert.equal(verifyPhone(signAccess(user)), null);
    assert.equal(verifyPhone('basura'), null);
  });
});

describe('secreto en produccion', () => {
  // jwt.js valida el secreto al cargarse; con ?query se importa una copia nueva del modulo.
  async function cargarEn(env, secreto) {
    const antes = { NODE_ENV: process.env.NODE_ENV, JWT_SECRET: process.env.JWT_SECRET };
    process.env.NODE_ENV = env;
    if (secreto === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secreto;
    try {
      return await import(`../src/lib/jwt.js?caso=${Math.random()}`);
    } finally {
      if (antes.NODE_ENV === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = antes.NODE_ENV;
      process.env.JWT_SECRET = antes.JWT_SECRET;
    }
  }

  it('no arranca sin secreto', async () => {
    await assert.rejects(cargarEn('production', undefined), /JWT_SECRET/);
  });

  it('no arranca con el valor de ejemplo del repositorio', async () => {
    await assert.rejects(cargarEn('production', 'cambia-esto-en-produccion'), /JWT_SECRET/);
  });

  it('no arranca con un secreto corto', async () => {
    await assert.rejects(cargarEn('production', 'corto'), /JWT_SECRET/);
  });

  it('arranca con un secreto real de al menos 32 caracteres', async () => {
    const mod = await cargarEn('production', 'x'.repeat(40));
    assert.equal(typeof mod.signAccess, 'function');
  });
});

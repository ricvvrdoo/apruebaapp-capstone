import './setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, NEXT, EXCHANGE_COST, emptyWallet, award, walletProgress } from '../src/lib/medals.js';

describe('billetera de medallas', () => {
  it('los niveles van de bronce a platino', () => {
    assert.deepEqual(TIERS, ['bronze', 'silver', 'gold', 'diamond', 'platinum']);
  });

  it('emptyWallet parte en cero y devuelve un objeto nuevo cada vez', () => {
    const a = emptyWallet();
    assert.deepEqual(a, { bronze: 0, silver: 0, gold: 0, diamond: 0, platinum: 0 });
    a.bronze = 3;
    assert.equal(emptyWallet().bronze, 0);
  });

  it('award suma al nivel indicado y devuelve la misma billetera', () => {
    const w = emptyWallet();
    assert.equal(award(w, 'bronze', 2), w);
    award(w, 'bronze', 3);
    award(w, 'gold', 1);
    assert.equal(w.bronze, 5);
    assert.equal(w.gold, 1);
    assert.equal(w.silver, 0);
  });

  it('award parte de cero si el nivel no existia en la billetera', () => {
    const w = {};
    award(w, 'silver', 4);
    assert.equal(w.silver, 4);
  });
});

describe('ruta de canje: 5 de un nivel = 1 del siguiente', () => {
  it('cada nivel apunta al siguiente y platino no se canjea', () => {
    assert.equal(EXCHANGE_COST, 5);
    assert.deepEqual(NEXT, { bronze: 'silver', silver: 'gold', gold: 'diamond', diamond: 'platinum' });
    assert.equal(NEXT.platinum, undefined);
  });

  it('con 5 bronces ya se puede canjear 1 vez', () => {
    assert.deepEqual(walletProgress({ bronze: 5 }), {
      bronze: { have: 5, needed: 5, next: 'silver', exchangeable: 1, missing: 0 },
    });
  });

  it('con 4 bronces todavia no se puede canjear y falta 1', () => {
    assert.deepEqual(walletProgress({ bronze: 4 }), {
      bronze: { have: 4, needed: 5, next: 'silver', exchangeable: 0, missing: 1 },
    });
  });

  it('12 bronces permiten 2 canjes y el progreso no pasa de 5', () => {
    const p = walletProgress({ bronze: 12 }).bronze;
    assert.equal(p.exchangeable, 2);
    assert.equal(p.have, 5);
    assert.equal(p.missing, 0);
  });

  it('elige el nivel mas bajo que ya se puede canjear', () => {
    assert.deepEqual(Object.keys(walletProgress({ bronze: 5, silver: 9 })), ['bronze']);
    assert.deepEqual(Object.keys(walletProgress({ bronze: 1, silver: 5 })), ['silver']);
  });

  it('si ninguno se puede canjear, muestra el mas cercano', () => {
    assert.deepEqual(Object.keys(walletProgress({ bronze: 1, silver: 4 })), ['silver']);
  });

  it('en caso de empate gana el nivel mas bajo', () => {
    assert.deepEqual(Object.keys(walletProgress({ bronze: 2, silver: 2 })), ['bronze']);
  });

  it('una billetera vacia o solo con platino muestra bronce sin avance', () => {
    assert.deepEqual(walletProgress({}), {
      bronze: { have: 0, needed: 5, next: 'silver', exchangeable: 0, missing: 5 },
    });
    assert.deepEqual(Object.keys(walletProgress({ platinum: 50 })), ['bronze']);
  });
});

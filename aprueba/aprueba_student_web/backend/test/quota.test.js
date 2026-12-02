import './setup.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_QUOTA, MAX_QUOTA, isUnlimited, quotaMax, todayKey, ensureQuotaDay, resetsAt } from '../src/lib/quota.js';
import { tzOf, isValidTimeZone, dayKey, shiftDay, nextMidnight } from '../src/lib/tz.js';

describe('quotaMax (cuota diaria)', () => {
  it('el plan gratuito parte con la cuota base de 10', () => {
    assert.equal(BASE_QUOTA, 10);
    assert.equal(quotaMax({ plan: 'free' }), 10);
  });

  it('sin bonos ni plan definido tambien es 10', () => {
    assert.equal(quotaMax({}), 10);
  });

  it('el bono del colegio suma 5', () => {
    assert.equal(quotaMax({ plan: 'free', bonuses: { school: true } }), 15);
  });

  it('el bono de la direccion suma 5', () => {
    assert.equal(quotaMax({ plan: 'free', bonuses: { address: true } }), 15);
  });

  it('los dos bonos llegan al maximo de 20', () => {
    assert.equal(MAX_QUOTA, 20);
    assert.equal(quotaMax({ plan: 'free', bonuses: { school: true, address: true } }), 20);
  });

  it('los bonos en false no suman', () => {
    assert.equal(quotaMax({ plan: 'free', bonuses: { school: false, address: false } }), 10);
  });

  it('los planes de pago no tienen limite', () => {
    assert.equal(quotaMax({ plan: 'uni' }), 999999);
    assert.equal(quotaMax({ plan: 'all' }), 999999);
  });
});

describe('isUnlimited', () => {
  it('es verdadero solo para planes distintos de free', () => {
    assert.ok(isUnlimited({ plan: 'uni' }));
    assert.ok(isUnlimited({ plan: 'all' }));
    assert.ok(!isUnlimited({ plan: 'free' }));
    assert.ok(!isUnlimited({}));
  });
});

describe('ensureQuotaDay (reinicio diario)', () => {
  it('crea la cuota del dia si el alumno no tenia', () => {
    const user = { plan: 'free' };
    const q = ensureQuotaDay(user);
    assert.equal(q.used, 0);
    assert.equal(q.day, todayKey(user));
    assert.equal(user.quota, q);
  });

  it('reinicia el contador cuando cambia el dia', () => {
    const user = { plan: 'free', quota: { day: '2000-01-01', used: 7 } };
    ensureQuotaDay(user);
    assert.deepEqual(user.quota, { day: todayKey(user), used: 0 });
  });

  it('conserva el contador si sigue siendo el mismo dia', () => {
    const user = { plan: 'free' };
    user.quota = { day: todayKey(user), used: 4 };
    ensureQuotaDay(user);
    assert.equal(user.quota.used, 4);
  });
});

describe('zona horaria del alumno', () => {
  // 2026-12-02 02:00 UTC: en Santiago (UTC-3, horario de verano) aun es el 1 de diciembre.
  const now = new Date('2026-12-02T02:00:00Z');

  it('el dia depende de la zona horaria elegida', () => {
    assert.equal(todayKey({ timezone: 'America/Santiago' }, now), '2026-12-01');
    assert.equal(todayKey({ timezone: 'Asia/Tokyo' }, now), '2026-12-02');
  });

  it('la cuota se reinicia a la medianoche del alumno, no a la de UTC', () => {
    assert.equal(resetsAt({ timezone: 'America/Santiago' }, now), '2026-12-02T03:00:00.000Z');
  });

  it('sin zona valida usa la del pais y, si no, Santiago', () => {
    assert.equal(tzOf({ timezone: 'no/existe', country: 'UK' }), 'Europe/London');
    assert.equal(tzOf({ country: 'cl' }), 'America/Santiago');
    assert.equal(tzOf({}), 'America/Santiago');
    assert.equal(tzOf(undefined), 'America/Santiago');
  });

  it('valida los nombres de zona', () => {
    assert.ok(isValidTimeZone('America/Santiago'));
    assert.ok(!isValidTimeZone('no/existe'));
    assert.ok(!isValidTimeZone(''));
    assert.ok(!isValidTimeZone(42));
  });

  it('shiftDay suma y resta dias, incluso cruzando de mes y de anio', () => {
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  });

  it('nextMidnight acierta aunque el dia dure 23 horas (cambio de hora)', () => {
    // Chile adelanta el reloj el primer domingo de septiembre: ese dia dura 23 h.
    const before = new Date('2026-09-06T12:00:00Z');
    const midnight = nextMidnight('America/Santiago', before);
    assert.notEqual(dayKey(midnight, 'America/Santiago'), dayKey(before, 'America/Santiago'));
    assert.equal(dayKey(new Date(midnight.getTime() - 1), 'America/Santiago'), dayKey(before, 'America/Santiago'));
  });
});

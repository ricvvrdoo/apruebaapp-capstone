// 1.1/1.2/1.3/1.4/3: perfil, ajustes, preferencias, cuota, progreso, medallas, regalos,
// notificaciones, dispositivos, suscripcion, invoices, export.
import { Router } from 'express';
import bcrypt from '../lib/password.js';
import { ok, created, fail, noContent } from '../lib/envelope.js';
import { wrap } from '../middleware/error.js';
import { authRequired } from '../middleware/auth.js';
import { COL, get, set, add, patch, del, query, list } from '../data/repo.js';
import { TIERS, NEXT, walletProgress, award } from '../lib/medals.js';
import { quotaMax, ensureQuotaDay, isUnlimited, BASE_QUOTA, MAX_QUOTA, resetsAt, todayKey } from '../lib/quota.js';
import { streakView } from '../lib/streak.js';
import { tzOf, isValidTimeZone, dayKey, shiftDay } from '../lib/tz.js';
import { LIMITS, hit } from '../lib/rateLimit.js';
import { verifyPhone } from '../lib/jwt.js';
import { demoMode } from '../lib/demo.js';
import { findCountry, findGrade } from '../data/catalog.js';
import { langOf, testLabel } from '../lib/lang.js';
import { exportUserData, eraseUser } from '../lib/account.js';
import { saveUser, track, UserConflict } from '../lib/userStore.js';

const r = Router();
r.use(authRequired);
// Guarda solo lo que la peticion cambio, sin pisar cambios simultaneos (lib/userStore.js).
const save = (u) => saveUser(u);

// GET /me
r.get('/me', wrap(async (req, res) => {
  const u = req.user; ensureQuotaDay(u); await save(u);
  return ok(res, {
    id: u.id, name: u.name, email: u.email, plan: u.plan,
    // La racha cuenta practicar (no iniciar sesion); ver lib/streak.js.
    streak: streakView(u).streak, streakStatus: streakView(u).status,
    quota: { used: u.quota.used, max: quotaMax(u) }, medals: u.medals,
    // Zona horaria efectiva: define cuando empieza el dia (cuota, racha, regalos).
    timezone: tzOf(u),
    school: u.school || null, age: u.age || null, region: u.region || null,
    // El cliente lo usa para decidir si pide contrasena al borrar la cuenta.
    authProvider: u.authProvider || 'password',
    phone: u.phone || null, phoneVerified: !!u.phoneVerified,
    country: u.country || null, language: u.language || u.locale || 'es',
    gradeId: u.gradeId || null, onboarded: !!u.onboarded,
  });
}));

// PATCH /me/phone  (asocia un telefono verificado a la cuenta; flujo social)
r.patch('/me/phone', wrap(async (req, res) => {
  const { phoneToken } = req.body || {};
  if (!phoneToken) return fail(res, 400, 'VALIDATION_ERROR', 'phoneToken es obligatorio', { field: 'phoneToken' });
  const payload = verifyPhone(phoneToken);
  if (!payload) return fail(res, 401, 'PHONE_TOKEN_INVALID', 'El phoneToken es invalido o expiro', { field: 'phoneToken' });
  const taken = await query(COL.users, [['phone', '==', payload.sub]], (x) => x.id !== req.user.id);
  if (taken.length) return fail(res, 409, 'PHONE_ALREADY_IN_USE', 'Ya existe una cuenta con ese telefono');
  const u = req.user;
  u.phone = payload.sub;
  u.phoneVerified = true;
  u.firebaseUid = payload.firebaseUid || u.firebaseUid || null;
  if (!u.country && payload.country) u.country = payload.country;
  if (!u.language && payload.language) { u.language = payload.language; u.locale = payload.language; }
  await save(u);
  return ok(res, { phone: u.phone, phoneVerified: true, country: u.country || null, language: u.language || u.locale });
}));

// PATCH /me
r.patch('/me', wrap(async (req, res) => {
  const { name, school, age, region } = req.body || {};
  // Antes se guardaba cualquier valor (un numero como nombre, una edad de texto).
  const texto = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
  if (name != null && !texto(name, 80)) return fail(res, 400, 'VALIDATION_ERROR', 'name debe ser texto de 1 a 80 caracteres', { field: 'name' });
  if (school != null && !texto(school, 120)) return fail(res, 400, 'VALIDATION_ERROR', 'school debe ser texto de 1 a 120 caracteres', { field: 'school' });
  if (region != null && !texto(region, 80)) return fail(res, 400, 'VALIDATION_ERROR', 'region debe ser texto de 1 a 80 caracteres', { field: 'region' });
  if (age != null && !(Number.isInteger(age) && age >= 10 && age <= 100)) return fail(res, 400, 'VALIDATION_ERROR', 'age debe ser un entero entre 10 y 100', { field: 'age' });
  const u = req.user;
  if (name != null) u.name = name.trim();
  if (school != null) u.school = school.trim();
  if (age != null) u.age = age;
  if (region != null) u.region = region.trim();
  await save(u);
  return ok(res, { id: u.id, name: u.name, school: u.school, age: u.age, region: u.region });
}));

// DELETE /me
r.delete('/me', wrap(async (req, res) => {
  const u = req.user;
  if (u.authProvider === 'password') {
    const { password } = req.body || {};
    if (!password || !bcrypt.compareSync(password, u.passwordHash || '')) {
      return fail(res, 401, 'AUTH_INVALID_CREDENTIALS', 'La contrasena de confirmacion es incorrecta');
    }
  }
  await eraseUser(u);
  return noContent(res);
}));

// GET /me/settings
r.get('/me/settings', wrap(async (req, res) => {
  const u = req.user;
  return ok(res, {
    locale: u.locale || 'es', theme: u.theme || 'light', dailyReminder: u.dailyReminder !== false,
    selectedTests: u.selectedTests || [], format: u.format || 'random', difficulty: u.difficulty || 'd2',
    timezone: tzOf(u),
  });
}));

// PATCH /me/settings
r.patch('/me/settings', wrap(async (req, res) => {
  const { locale, theme, dailyReminder, timezone } = req.body || {};
  const u = req.user;
  if (locale && !['es', 'en'].includes(locale)) return fail(res, 400, 'VALIDATION_ERROR', 'locale invalido');
  if (theme && !['light', 'dark'].includes(theme)) return fail(res, 400, 'VALIDATION_ERROR', 'theme invalido');
  if (timezone !== undefined && !isValidTimeZone(timezone)) {
    return fail(res, 400, 'VALIDATION_ERROR', 'timezone invalida: usa un nombre IANA, por ejemplo America/Santiago', { field: 'timezone' });
  }
  if (locale) u.locale = locale;
  if (theme) u.theme = theme;
  if (timezone) u.timezone = timezone;
  if (dailyReminder != null) u.dailyReminder = !!dailyReminder;
  await save(u);
  return ok(res, { locale: u.locale, theme: u.theme, dailyReminder: u.dailyReminder, timezone: tzOf(u) });
}));

const prefsOf = (u) => ({
  country: u.country || null,
  language: u.language || u.locale || 'es',
  gradeId: u.gradeId || null,
  selectedTests: u.selectedTests || [],
  format: u.format || 'random',
  difficulty: u.difficulty || 'd2',
  onboarded: !!u.onboarded,
});

// GET /me/preferences
r.get('/me/preferences', wrap(async (req, res) => ok(res, prefsOf(req.user))));

// PUT /me/preferences
// Guarda pais, idioma y grado del onboarding (pantallas confirm-locale /
// select-grade / select-tests). format y difficulty son opcionales: el wireframe
// los fija en un paso posterior.
r.put('/me/preferences', wrap(async (req, res) => {
  const { selectedTests, format, difficulty, country, language, gradeId } = req.body || {};
  if (!Array.isArray(selectedTests) || selectedTests.length === 0) return fail(res, 400, 'NO_TESTS_SELECTED', 'Debe seleccionarse al menos una prueba');
  if (country != null && !findCountry(country)) return fail(res, 400, 'VALIDATION_ERROR', 'country invalido', { field: 'country' });
  if (language != null && !['es', 'en'].includes(language)) return fail(res, 400, 'VALIDATION_ERROR', 'language invalido', { field: 'language' });
  if (gradeId != null) {
    const grade = findGrade(gradeId);
    if (!grade) return fail(res, 400, 'INVALID_GRADE', 'El grado indicado no existe', { field: 'gradeId' });
    const targetCountry = (country || req.user.country || grade.country).toUpperCase();
    if (grade.country !== targetCountry) return fail(res, 422, 'GRADE_COUNTRY_MISMATCH', 'El grado no pertenece al pais seleccionado', { field: 'gradeId' });
  }
  if (format != null && !['random', 'facsim'].includes(format)) return fail(res, 400, 'VALIDATION_ERROR', 'format invalido', { field: 'format' });
  if (difficulty != null && !['d1', 'd2', 'd3', 'd4'].includes(difficulty)) return fail(res, 400, 'VALIDATION_ERROR', 'difficulty invalido', { field: 'difficulty' });
  if (format === 'facsim' && req.user.plan === 'free') return fail(res, 422, 'FORMAT_REQUIRES_PLAN', 'El formato facsimil requiere un plan de pago');

  const u = req.user;
  u.selectedTests = selectedTests;
  if (country != null) u.country = String(country).toUpperCase();
  if (language != null) { u.language = language; u.locale = language; }
  if (gradeId != null) u.gradeId = gradeId;
  if (format != null) u.format = format;
  if (difficulty != null) u.difficulty = difficulty;
  u.onboarded = true;
  await save(u);
  return ok(res, prefsOf(u));
}));

// GET /me/quota
r.get('/me/quota', wrap(async (req, res) => {
  const u = req.user; ensureQuotaDay(u); await save(u);
  return ok(res, {
    used: u.quota.used, max: quotaMax(u), base: BASE_QUOTA,
    bonuses: u.bonuses || { school: false, address: false }, unlimited: isUnlimited(u), resetsAt: resetsAt(u),
  });
}));

// POST /me/quota/unlock
r.post('/me/quota/unlock', wrap(async (req, res) => {
  const { type, school, region, age } = req.body || {};
  if (!['school', 'address'].includes(type)) return fail(res, 400, 'VALIDATION_ERROR', 'type invalido');
  const u = req.user; u.bonuses = u.bonuses || { school: false, address: false };
  if (u.bonuses[type === 'school' ? 'school' : 'address']) return fail(res, 409, 'BONUS_ALREADY_CLAIMED', 'Esta bonificacion ya fue reclamada');
  if (quotaMax(u) >= MAX_QUOTA) return fail(res, 422, 'QUOTA_MAX_REACHED', 'La cuota ya esta en su maximo');
  if (type === 'school') { if (!school) return fail(res, 400, 'VALIDATION_ERROR', 'school requerido'); u.school = school; u.bonuses.school = true; }
  else { if (!region) return fail(res, 400, 'VALIDATION_ERROR', 'region requerida'); u.region = region; u.bonuses.address = true; }
  if (age != null) u.age = age;
  award(u.medals, 'bronze', 1);
  const key = type === 'school' ? 'school' : 'address';
  // Dos solicitudes a la vez no cobran el bono dos veces.
  await saveUser(u, { onlyIf: (fresh) => (fresh.bonuses?.[key] ? new UserConflict(409, 'BONUS_ALREADY_CLAIMED', 'Esta bonificacion ya fue reclamada') : true) });
  await add(COL.medalLedger, { userId: u.id, tier: 'bronze', amount: 1, reason: 'quota_unlock', createdAt: new Date().toISOString() }, 'mdl');
  return ok(res, { used: u.quota.used, max: quotaMax(u), bonuses: u.bonuses });
}));

// GET /me/progress
// Progreso por prueba = acierto de las ultimas PROGRESS_WINDOW respuestas. Con menos de
// PROGRESS_MIN_ANSWERS no hay datos suficientes (hasData false): la web muestra "sin datos"
// en lugar de un porcentaje poco fiable. `percent` sigue siendo un entero (0 sin respuestas)
// para los clientes que ya lo leen (app Flutter).
const PROGRESS_WINDOW = 20;
const PROGRESS_MIN_ANSWERS = 5;
r.get('/me/progress', wrap(async (req, res) => {
  const u = req.user;
  const answers = await query(COL.answers, [['userId', '==', u.id]]);
  const tests = await list(COL.tests);
  const byTest = {};
  for (const a of answers) (byTest[a.testId] ||= []).push(a);
  const selected = u.selectedTests?.length ? u.selectedTests : tests.map((t) => t.id);
  const data = selected.map((id) => {
    const t = tests.find((x) => x.id === id);
    const all = byTest[id] || [];
    const recent = [...all].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, PROGRESS_WINDOW);
    const correct = recent.filter((a) => a.correct).length;
    return {
      testId: id,
      label: t ? testLabel(t, langOf(req)) : id,
      percent: recent.length ? Math.round((correct / recent.length) * 100) : 0,
      hasData: recent.length >= PROGRESS_MIN_ANSWERS,
      answered: all.length,
      recent: recent.length,
    };
  });
  // Actividad reciente (meta): alimenta "Continuar practicando" y la tarjeta de actividad de Inicio.
  // El dia se mide en la zona horaria del alumno; "esta semana" son los ultimos 7 dias incluyendo hoy.
  const tz = tzOf(u);
  const today = dayKey(new Date(), tz);
  const weekStart = shiftDay(today, -6);
  let last = null;
  let answeredToday = 0;
  let answeredThisWeek = 0;
  for (const a of answers) {
    if (!a.createdAt) continue;
    const day = dayKey(new Date(a.createdAt), tz);
    if (day === today) answeredToday++;
    if (day >= weekStart && day <= today) answeredThisWeek++;
    if (!last || a.createdAt > last.createdAt) last = a;
  }
  const lastKnown = last && tests.some((t) => t.id === last.testId);
  return ok(res, data, 200, {
    lastTestId: lastKnown ? last.testId : null,
    lastAnsweredAt: last?.createdAt || null,
    answeredToday,
    answeredThisWeek,
  });
}));

// GET /me/medals
r.get('/me/medals', wrap(async (req, res) => {
  return ok(res, { wallet: req.user.medals, progress: walletProgress(req.user.medals) });
}));

// POST /me/medals/exchange
r.post('/me/medals/exchange', wrap(async (req, res) => {
  const { from, quantity } = req.body || {};
  if (!NEXT[from]) return fail(res, 400, 'INVALID_TIER', 'El nivel de origen no admite canje');
  const qty = quantity || 5;
  if (qty % 5 !== 0 || qty <= 0) return fail(res, 400, 'VALIDATION_ERROR', 'quantity debe ser multiplo de 5');
  const u = req.user;
  if ((u.medals[from] || 0) < qty) return fail(res, 422, 'INSUFFICIENT_MEDALS', 'No tienes suficientes medallas para canjear');
  const to = NEXT[from]; const gained = qty / 5;
  u.medals[from] -= qty; u.medals[to] = (u.medals[to] || 0) + gained;
  await save(u);
  await add(COL.medalLedger, { userId: u.id, tier: to, amount: gained, reason: `exchange_${from}`, createdAt: new Date().toISOString() }, 'mdl');
  return ok(res, { wallet: u.medals, exchanged: { from, to, amount: gained } });
}));

// GET /me/gifts
r.get('/me/gifts', wrap(async (req, res) => {
  const u = req.user;
  const today = todayKey(u);
  const used = u.giftDay === today ? (u.giftUsed || 0) : 0;
  // amigos: miembros de grupos compartidos
  const myGroups = (await query(COL.groupMembers, [['userId', '==', u.id]])).map((m) => m.groupId);
  const friends = [];
  const seen = new Set();
  for (const gid of myGroups) {
    const members = await query(COL.groupMembers, [['groupId', '==', gid]], (m) => m.userId !== u.id);
    for (const m of members) {
      if (seen.has(m.userId)) continue; seen.add(m.userId);
      friends.push({ userId: m.userId, name: m.name, giftedToday: 0 });
    }
  }
  return ok(res, { daily: { used, max: 10 }, bronzeAvailable: u.medals.bronze, friends });
}));

// POST /me/gifts
r.post('/me/gifts', wrap(async (req, res) => {
  const { recipients } = req.body || {};
  if (!Array.isArray(recipients) || recipients.length === 0) return fail(res, 400, 'VALIDATION_ERROR', 'recipients es obligatorio');
  const u = req.user;
  // Un monto negativo o decimal pasaba las validaciones y sumaba medallas al emisor.
  const seen = new Set();
  for (const rcp of recipients) {
    if (!rcp || typeof rcp.userId !== 'string' || !Number.isInteger(rcp.amount) || rcp.amount < 1) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Cada destinatario necesita userId y un amount entero positivo', { field: 'recipients' });
    }
    if (rcp.userId === u.id) return fail(res, 422, 'CANNOT_GIFT_SELF', 'No puedes regalarte medallas a ti mismo');
    if (seen.has(rcp.userId)) return fail(res, 400, 'VALIDATION_ERROR', 'Hay destinatarios repetidos', { field: 'recipients' });
    seen.add(rcp.userId);
  }
  const today = todayKey(u);
  if (u.giftDay !== today) { u.giftDay = today; u.giftUsed = 0; }
  const total = recipients.reduce((s, x) => s + x.amount, 0);
  if (u.giftUsed + total > 10) return fail(res, 422, 'DAILY_GIFT_LIMIT', 'Se supero el limite de 10 regalos diarios');
  if ((u.medals.bronze || 0) < total) return fail(res, 422, 'INSUFFICIENT_MEDALS', 'No tienes suficientes bronces');
  // validar grupo compartido
  const myGroups = new Set((await query(COL.groupMembers, [['userId', '==', u.id]])).map((m) => m.groupId));
  for (const rcp of recipients) {
    const shares = await query(COL.groupMembers, [['userId', '==', rcp.userId]], (m) => myGroups.has(m.groupId));
    if (shares.length === 0) return fail(res, 403, 'NOT_IN_SHARED_GROUP', 'El destinatario no comparte ningun grupo contigo');
    // Si la cuenta ya no existe (membresia huerfana), las medallas se descontaban y se perdian.
    if (!(await get(COL.users, rcp.userId))) return fail(res, 404, 'NOT_FOUND', 'El destinatario no existe');
  }
  // Primero se descuenta al emisor (falla si dos regalos a la vez dejan el saldo
  // negativo o superan el limite diario) y despues se acredita a cada destinatario.
  u.medals.bronze -= total;
  u.giftUsed += total;
  await save(u);
  for (const rcp of recipients) {
    const target = track(await get(COL.users, rcp.userId));
    target.medals = target.medals || {};
    target.medals.bronze = (target.medals.bronze || 0) + rcp.amount;
    await saveUser(target);
  }
  return ok(res, { gifted: total, daily: { used: u.giftUsed, max: 10 }, bronzeAvailable: u.medals.bronze });
}));

// GET /me/notifications
r.get('/me/notifications', wrap(async (req, res) => {
  const onlyUnread = req.query.unread === 'true';
  let items = await query(COL.notifications, [['userId', '==', req.user.id]]);
  items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const unreadCount = items.filter((n) => !n.read).length;
  if (onlyUnread) items = items.filter((n) => !n.read);
  return ok(res, items.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, read: !!n.read, createdAt: n.createdAt })), 200, { unreadCount });
}));

// PATCH /me/notifications/:id/read
r.patch('/me/notifications/:id/read', wrap(async (req, res) => {
  const n = await get(COL.notifications, req.params.id);
  if (!n || n.userId !== req.user.id) return fail(res, 404, 'NOT_FOUND', 'La notificacion no existe');
  await patch(COL.notifications, n.id, { read: true });
  return ok(res, { id: n.id, read: true });
}));

// POST /me/notifications/read-all
r.post('/me/notifications/read-all', wrap(async (req, res) => {
  const items = await query(COL.notifications, [['userId', '==', req.user.id]], (n) => !n.read);
  for (const n of items) await patch(COL.notifications, n.id, { read: true });
  return ok(res, { marked: items.length, unreadCount: 0 });
}));

// PUT /me/notifications/preferences
r.put('/me/notifications/preferences', wrap(async (req, res) => {
  const { dailyReminder, reminderTime, channels } = req.body || {};
  if (dailyReminder == null) return fail(res, 400, 'VALIDATION_ERROR', 'dailyReminder es obligatorio');
  const u = req.user;
  u.dailyReminder = !!dailyReminder; u.reminderTime = reminderTime || u.reminderTime || '19:00';
  if (channels) u.notifChannels = channels;
  await save(u);
  return ok(res, { dailyReminder: u.dailyReminder, reminderTime: u.reminderTime });
}));

// POST /devices
r.post('/devices', wrap(async (req, res) => {
  const { platform, pushToken, deviceId } = req.body || {};
  if (!platform || !pushToken) return fail(res, 400, 'VALIDATION_ERROR', 'platform y pushToken son obligatorios');
  const id = deviceId || `dev_${Math.random().toString(36).slice(2, 8)}`;
  await set(COL.devices, id, { id, userId: req.user.id, platform, pushToken, createdAt: new Date().toISOString() });
  return created(res, { id, platform, registered: true });
}));

// DELETE /devices/:id
r.delete('/devices/:id', wrap(async (req, res) => {
  const d = await get(COL.devices, req.params.id);
  if (!d || d.userId !== req.user.id) return fail(res, 404, 'NOT_FOUND', 'Dispositivo no encontrado');
  await del(COL.devices, d.id);
  return noContent(res);
}));

// GET /me/subscription
r.get('/me/subscription', wrap(async (req, res) => {
  const sub = await query(COL.subscriptions, [['userId', '==', req.user.id]], (s) => s.status !== 'canceled');
  const s = sub.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  if (!s) return ok(res, null);
  return ok(res, {
    id: s.id, plan: s.plan, billingCycle: s.billingCycle, status: s.status,
    currentPeriodEnd: s.currentPeriodEnd, cancelAtPeriodEnd: !!s.cancelAtPeriodEnd,
    paymentMethod: s.paymentMethod || { brand: 'visa', last4: '4242' },
  });
}));

// POST /me/subscription/change
r.post('/me/subscription/change', wrap(async (req, res) => {
  // Cambiar de plan deberia cobrar la diferencia; sin pagos integrados, solo en modo demo.
  if (!demoMode()) return fail(res, 503, 'PAYMENTS_DISABLED', 'Los cambios de plan aun no estan habilitados');
  const { plan, billingCycle } = req.body || {};
  if (plan !== undefined && (plan === 'free' || !(await get(COL.plans, String(plan))))) {
    return fail(res, 400, 'VALIDATION_ERROR', 'El plan indicado no existe', { field: 'plan' });
  }
  if (billingCycle !== undefined && !['monthly', 'yearly'].includes(billingCycle)) {
    return fail(res, 400, 'VALIDATION_ERROR', 'El ciclo de facturacion indicado no existe', { field: 'billingCycle' });
  }
  const s = (await query(COL.subscriptions, [['userId', '==', req.user.id], ['status', '==', 'active']]))[0];
  if (!s) return fail(res, 404, 'NO_ACTIVE_SUBSCRIPTION', 'No hay suscripcion activa para modificar');
  if (plan) { s.plan = plan; req.user.plan = plan; await save(req.user); }
  if (billingCycle) s.billingCycle = billingCycle;
  await set(COL.subscriptions, s.id, s);
  return ok(res, { id: s.id, plan: s.plan, billingCycle: s.billingCycle, status: 'active' });
}));

// POST /me/subscription/cancel
r.post('/me/subscription/cancel', wrap(async (req, res) => {
  const { immediate } = req.body || {};
  const s = (await query(COL.subscriptions, [['userId', '==', req.user.id], ['status', '==', 'active']]))[0];
  if (!s) return fail(res, 404, 'NO_ACTIVE_SUBSCRIPTION', 'No hay suscripcion activa');
  if (immediate) { s.status = 'canceled'; req.user.plan = 'free'; await save(req.user); await set(COL.subscriptions, s.id, s); return ok(res, { id: s.id, status: 'canceled' }); }
  s.cancelAtPeriodEnd = true; await set(COL.subscriptions, s.id, s);
  return ok(res, { id: s.id, status: 'active', cancelAtPeriodEnd: true, activeUntil: s.currentPeriodEnd });
}));

// GET /me/invoices
r.get('/me/invoices', wrap(async (req, res) => {
  const items = (await query(COL.invoices, [['userId', '==', req.user.id]])).sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
  return ok(res, items.map((i) => ({ id: i.id, amount: i.amount, currency: i.currency, status: i.status, paidAt: i.paidAt, pdfUrl: i.pdfUrl })));
}));

// GET /me/data-export
// Entrega en la misma respuesta todo lo que se guarda del alumno (derecho de acceso y portabilidad).
// Hasta 5 exportaciones por hora: cada una lee todas las colecciones del alumno.
r.get('/me/data-export', wrap(async (req, res) => {
  const { retryAfter } = await hit(LIMITS.dataExport, req.user.id);
  if (retryAfter) {
    res.set('Retry-After', String(retryAfter));
    return fail(res, 429, 'EXPORT_RATE_LIMITED', 'Alcanzaste el maximo de exportaciones por hora; intenta mas tarde');
  }
  return ok(res, await exportUserData(req.user));
}));

export default r;

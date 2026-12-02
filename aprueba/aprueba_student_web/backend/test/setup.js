// Preparacion comun de las pruebas unitarias. Cada archivo de prueba lo importa
// PRIMERO: los modulos de src/ leen el entorno al cargarse (jwt.js valida el
// secreto, repo.js elige el driver).
//
// - Driver en memoria y sin escribir .data/db.json: no toca los datos de desarrollo.
// - Secreto de prueba propio: la API no depende de un .env.
delete process.env.DATA_DRIVER;
delete process.env.FIRESTORE_EMULATOR_HOST;
delete process.env.NODE_ENV;
process.env.MEMORY_PERSIST = 'false';
process.env.JWT_SECRET = 'secreto-de-pruebas-unitarias-no-es-real-0123456789';

export const TEST_SECRET = process.env.JWT_SECRET;

// Respuesta falsa de Express: guarda el estado y el cuerpo que enviaria el middleware.
export function mockRes() {
  const res = {
    statusCode: 200,
    body: undefined,
    status(code) { res.statusCode = code; return res; },
    json(body) { res.body = body; return res; },
  };
  return res;
}

// Usuario minimo valido para guardar en el repositorio.
export function makeUser(overrides = {}) {
  return {
    id: 'usr_test',
    name: 'Alumno de Prueba',
    email: 'prueba@correo.cl',
    plan: 'free',
    state: 'active',
    role: 'student',
    medals: { bronze: 0, silver: 0, gold: 0, diamond: 0, platinum: 0 },
    quota: { day: '2000-01-01', used: 0 },
    ...overrides,
  };
}

const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');
const svc = require('../../src/services/indicadorService');

const PWD = 'ind12345678';
const ts = Date.now();

// ============================================================
// Helpers idempotentes (patrón de workflow.test.js)
// ============================================================
async function ensureAdmin() {
  const { rows } = await pool.query(`SELECT id FROM usuario WHERE login = 'admin' LIMIT 1`);
  if (rows[0]) return rows[0].id;
  const hash = await bcrypt.hash('adminDemo123', 10);
  let { rows: p } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
  if (!p[0]) {
    const e = (await pool.query(
      `INSERT INTO empresa (codigo, nombre) VALUES ('IND-EMP','EI') RETURNING id`)).rows[0].id;
    const a = (await pool.query(
      `INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1,'IND-A','A') RETURNING id`, [e])).rows[0].id;
    const d = (await pool.query(
      `INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1,'IND-D','D') RETURNING id`, [a])).rows[0].id;
    const s = (await pool.query(
      `INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1,'IND-S','S') RETURNING id`, [d])).rows[0].id;
    ({ rows: p } = await pool.query(
      `INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1,'IND-P','P') RETURNING id`, [s]));
  }
  const { rows: created } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ('Admin','admin','admin@ind.local',$1,'administrador',$2,'activo') RETURNING id`,
    [hash, p[0].id]);
  return created[0].id;
}

let adminToken, colaId, agenteId, agenteToken;

beforeAll(async () => {
  await ensureAdmin();
  const lr = await request(app).post('/auth/login')
    .send({ usuario: 'admin', contraseña: 'adminDemo123' });
  adminToken = lr.body.token;

  // Cola con objetivos: FRA=15min, Res=60min
  const { rows: c } = await pool.query(
    `INSERT INTO cola (codigo, nombre, proceso_id, nivel_soporte, ordenamiento_id,
                        objetivo_primera_atencion_min, objetivo_resolucion_min, activo)
     VALUES ('IND-COLA', 'Cola Indicadores',
             (SELECT id FROM proceso WHERE codigo='incidentes' LIMIT 1),
             1,
             (SELECT id FROM cola_ordenamiento WHERE codigo='prioridad_antiguedad' LIMIT 1),
             15, 60, true)
     ON CONFLICT (codigo) DO UPDATE SET
       objetivo_primera_atencion_min = EXCLUDED.objetivo_primera_atencion_min,
       objetivo_resolucion_min = EXCLUDED.objetivo_resolucion_min,
       activo = true
     RETURNING id`);
  colaId = c[0].id;

  // Agente con rol_ticket + permiso
  const hash = await bcrypt.hash(PWD, 10);
  const { rows: pu } = await pool.query(`SELECT id FROM puesto LIMIT 1`);
  const { rows: u } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ('Agente IND', $1, $2, $3, 'consulta', $4, 'activo') RETURNING id`,
    [`ind_ag_${ts}`, `ind_ag_${ts}@t.local`, hash, pu[0].id]);
  agenteId = u[0].id;
  await pool.query(
    `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
     SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo='agente'`,
    [agenteId]);
  await request(app).post(`/admin/colas/${colaId}/permisos`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ rol_ticket_id: 'agente', puede_consultar: true, puede_atender: true });
  const lr2 = await request(app).post('/auth/login').send({ usuario: `ind_ag_${ts}`, contraseña: PWD });
  agenteToken = lr2.body.token;
});

afterAll(async () => {
  const client = await pool.connect();
  try {
    await client.query(`SET session_replication_role = replica;`);
    try {
      await client.query(`DELETE FROM ticket_bitacora WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'P17-%')`);
      await client.query(`DELETE FROM ticket_pausa WHERE ticket_id IN (SELECT id FROM ticket WHERE titulo LIKE 'P17-%')`);
      await client.query(`DELETE FROM ticket WHERE titulo LIKE 'P17-%'`);
    } finally {
      await client.query(`SET session_replication_role = DEFAULT;`);
    }
  } finally { client.release(); }

  await pool.query(`DELETE FROM cola_permiso WHERE cola_id = $1`, [colaId]);
  await pool.query(`DELETE FROM cola WHERE codigo = 'IND-COLA'`);
  await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id = $1`, [agenteId]);
  await pool.query(`DELETE FROM usuario WHERE id = $1`, [agenteId]);
  await pool.end();
});

// ============================================================
// P17-A — Función pura: precision exacta
// ============================================================
describe('P17 — función pura (sin BD)', () => {
  test('ticket cerrado con pausa: descuenta pausas de FRA, resolución y aging', () => {
    const creacion   = new Date('2026-01-01T10:00:00Z');
    const primera    = new Date('2026-01-01T10:10:00Z');  // FRA 10 min
    const resolucion = new Date('2026-01-01T11:50:00Z');  // Res raw 110 min
    const cierre     = new Date('2026-01-01T12:00:00Z');  // Aging raw 120 min
    const pausas = [{
      inicio: new Date('2026-01-01T10:30:00Z'),
      fin:    new Date('2026-01-01T11:00:00Z'),
    }];                                                     // 30 min pausa
    const now = new Date('2026-01-02T00:00:00Z');

    const r = svc.calcularIndicadoresTicket({
      fecha_creacion: creacion, fecha_primera_atencion: primera,
      fecha_resolucion: resolucion, fecha_cierre: cierre,
      cola_objetivo_primera_atencion_min: 15,
      cola_objetivo_resolucion_min: 60,
    }, pausas, now);

    expect(r.abierto).toBe(false);
    expect(r.fra_neto_min).toBe(10);              // 10 - 0 pausas antes
    expect(r.resolucion_neto_min).toBe(80);       // 110 - 30 pausa
    expect(r.aging_neto_min).toBe(90);            // 120 - 30 pausa
    expect(r.cumple_fra).toBe(true);              // 10 <= 15
    expect(r.cumple_resolucion).toBe(false);      // 80 > 60
    expect(r.pausas_totales_min).toBe(30);
  });

  test('ticket abierto: aging = now - creacion - pausas; FRA/resolución pendientes', () => {
    const creacion = new Date('2026-01-01T10:00:00Z');
    const pausas = [{
      inicio: new Date('2026-01-01T10:30:00Z'),
      fin:    new Date('2026-01-01T11:00:00Z'),
    }];
    const now = new Date('2026-01-01T12:00:00Z');

    const r = svc.calcularIndicadoresTicket({
      fecha_creacion: creacion, fecha_primera_atencion: null,
      fecha_resolucion: null, fecha_cierre: null,
      cola_objetivo_primera_atencion_min: 15,
      cola_objetivo_resolucion_min: 60,
    }, pausas, now);

    expect(r.abierto).toBe(true);
    expect(r.aging_neto_min).toBe(90);            // 120 - 30 pausa
    expect(r.fra_neto_min).toBe(null);            // no atendido aún
    expect(r.resolucion_neto_min).toBe(null);     // abierto
    expect(r.cumple_fra).toBe(null);              // pendiente
    expect(r.cumple_resolucion).toBe(null);       // pendiente
  });

  test('ticket con pausa ABIERTA: se cuenta en aging del abierto', () => {
    const creacion = new Date('2026-01-01T10:00:00Z');
    const pausas = [{
      inicio: new Date('2026-01-01T10:30:00Z'),
      fin: null, // pausa en curso
    }];
    const now = new Date('2026-01-01T12:00:00Z');

    const r = svc.calcularIndicadoresTicket({
      fecha_creacion: creacion, fecha_primera_atencion: null,
      fecha_resolucion: null, fecha_cierre: null,
      cola_objetivo_primera_atencion_min: 15,
      cola_objetivo_resolucion_min: 60,
    }, pausas, now);

    expect(r.abierto).toBe(true);
    expect(r.pausa_abierta_min).toBe(90);          // 12:00 - 10:30
    expect(r.aging_neto_min).toBe(30);             // 120 - 90 = 30
  });

  test('cumple FRA en el límite exacto (fra = objetivo) → true', () => {
    const creacion = new Date('2026-01-01T10:00:00Z');
    const primera = new Date('2026-01-01T10:15:00Z');  // exactamente 15 min

    const r = svc.calcularIndicadoresTicket({
      fecha_creacion: creacion, fecha_primera_atencion: primera,
      fecha_resolucion: new Date('2026-01-01T11:00:00Z'), fecha_cierre: null,
      cola_objetivo_primera_atencion_min: 15,
      cola_objetivo_resolucion_min: 60,
    }, [], new Date('2026-01-01T12:00:00Z'));

    expect(r.fra_neto_min).toBe(15);
    expect(r.cumple_fra).toBe(true);               // límite pertenece al objetivo
  });

  test('sin objetivo configurado → cumplimiento null (no se evalúa)', () => {
    const r = svc.calcularIndicadoresTicket({
      fecha_creacion: new Date('2026-01-01T10:00:00Z'),
      fecha_primera_atencion: new Date('2026-01-01T10:10:00Z'),
      fecha_resolucion: new Date('2026-01-01T10:30:00Z'),
      fecha_cierre: null,
      cola_objetivo_primera_atencion_min: null,
      cola_objetivo_resolucion_min: null,
    }, [], new Date('2026-01-01T11:00:00Z'));
    expect(r.cumple_fra).toBe(null);
    expect(r.cumple_resolucion).toBe(null);
  });
});

// ============================================================
// P17-B — HTTP con datos controlados en la BD
// ============================================================
describe('P17 — tablero HTTP con datos controlados (pausas + abiertos)', () => {
  let ticketA, ticketB, ticketC;

  beforeAll(async () => {
    // Tickets insertados con timestamps controlados vía SQL
    // A: cerrado, cumple FRA, no cumple resolución
    // B: abierto, con pausa cerrada
    // C: cerrado, cumple ambos

    const insertTicket = async (sufijo, offsets) => {
      const { rows } = await pool.query(
        `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
            servicio_n2_id, servicio_n1_id, tipo_ticket_id, proceso_id, cola_id,
            estado_id, canal_id, motivo_sin_ci,
            fecha_creacion, fecha_primera_atencion, fecha_resolucion, fecha_cierre)
         SELECT $1, 'test P17',
           (SELECT id FROM usuario WHERE login='admin'),
           (SELECT id FROM usuario WHERE login='admin'),
           (SELECT id FROM servicio_n2 WHERE estado<>'inactivo' LIMIT 1),
           (SELECT id FROM servicio_n1 LIMIT 1),
           (SELECT id FROM tipo_ticket WHERE codigo='incidente'),
           (SELECT id FROM proceso WHERE codigo='incidentes'),
           (SELECT id FROM cola WHERE codigo='IND-COLA'),
           (SELECT id FROM ticket_estado WHERE codigo = $2),
           (SELECT id FROM ticket_canal WHERE codigo='portal'),
           'sin CI P17',
           now() - ($3::int || ' minutes')::interval,
           CASE WHEN $4::int IS NULL THEN NULL ELSE now() - ($4::int || ' minutes')::interval END,
           CASE WHEN $5::int IS NULL THEN NULL ELSE now() - ($5::int || ' minutes')::interval END,
           CASE WHEN $6::int IS NULL THEN NULL ELSE now() - ($6::int || ' minutes')::interval END
         RETURNING id, numero`,
        [`P17-${sufijo}-${ts}`, offsets.estado, offsets.creadoMin,
         offsets.primeraMin, offsets.resueltoMin, offsets.cierreMin]
      );
      return rows[0].id;
    };

    ticketA = await insertTicket('A', {
      estado: 'cerrado', creadoMin: 120, primeraMin: 110,
      resueltoMin: 10, cierreMin: 5,   // ← 120−10 = 110 raw; 5 < 10 mantiene orden
    });
    // Pausa A: hace 90 min → 60 min (30 min)
    await pool.query(
      `INSERT INTO ticket_pausa (ticket_id, inicio, fin, motivo)
       VALUES ($1, now() - interval '90 minutes', now() - interval '60 minutes', 'test')`,
      [ticketA]);

    ticketB = await insertTicket('B', {
      estado: 'en_progreso', creadoMin: 60, primeraMin: null,
      resueltoMin: null, cierreMin: null,
    });
    // Pausa B: hace 40 → 20 min (20 min, cerrada)
    await pool.query(
      `INSERT INTO ticket_pausa (ticket_id, inicio, fin, motivo)
       VALUES ($1, now() - interval '40 minutes', now() - interval '20 minutes', 'test')`,
      [ticketB]);

    ticketC = await insertTicket('C', {
      estado: 'cerrado', creadoMin: 30, primeraMin: 25,
      resueltoMin: 5, cierreMin: 3,
    });
    // Sin pausas
  });

  test('GET /indicadores/tablero devuelve KPIs coherentes', async () => {
    const r = await request(app)
      .get(`/indicadores/tablero?cola_id=${colaId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(r.status).toBe(200);
    const k = r.body.kpis;

    // Abiertos: solo B
    expect(k.tickets_abiertos).toBe(1);
    expect(k.tickets_resueltos).toBe(2);

    // Aging de abiertos: B = (60 - 20) = 40 min (con tolerancia ±2 min)
    expect(k.aging_promedio_abiertos_min).toBeGreaterThanOrEqual(38);
    expect(k.aging_promedio_abiertos_min).toBeLessThanOrEqual(42);

    // Cumplimiento FRA: A cumple (10 ≤ 15), C cumple (5 ≤ 15). 2/2 = 100%
    expect(k.cumplimiento_fra_pct).toBe(100);

    // Cumplimiento resolución: A no cumple (100 - 30 = 70 > 60), C cumple (25 ≤ 60). 1/2 = 50%
    expect(k.cumplimiento_resolucion_pct).toBe(50);

    // Pausados: solo B tiene pausa abierta? No: A y B tienen pausas CERRADAS.
    // tickets_pausados cuenta tickets con pausa_abierta_min > 0 → 0 (ninguna pausa abierta)
    expect(k.tickets_pausados).toBe(0);
  });

  test('ticket A (cerrado con pausa) tiene resolución neta > objetivo', async () => {
    const r = await request(app)
      .get(`/indicadores/tablero?cola_id=${colaId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const ta = r.body.tickets.find(t => t.id === ticketA);
    expect(ta).toBeTruthy();
    // raw 110 min - 30 pausa = 80 min (± 2 por drift)
    expect(ta.resolucion_neto_min).toBeGreaterThanOrEqual(78);
    expect(ta.resolucion_neto_min).toBeLessThanOrEqual(82);
    expect(ta.cumple_resolucion).toBe(false);
    expect(ta.cumple_fra).toBe(true);
    expect(ta.abierto).toBe(false);
  });

  test('ticket B (abierto con pausa) está en abiertos con aging correcto', async () => {
    const r = await request(app)
      .get(`/indicadores/tablero?cola_id=${colaId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const tb = r.body.tickets.find(t => t.id === ticketB);
    expect(tb).toBeTruthy();
    expect(tb.abierto).toBe(true);
    // raw 60 min - 20 pausa = 40 min (± 2)
    expect(tb.aging_neto_min).toBeGreaterThanOrEqual(38);
    expect(tb.aging_neto_min).toBeLessThanOrEqual(42);
    expect(tb.fra_neto_min).toBe(null);
    expect(tb.resolucion_neto_min).toBe(null);
    expect(tb.cumple_fra).toBe(null);
    expect(tb.cumple_resolucion).toBe(null);
  });

  test('GET /indicadores/niveles-soporte expone la reconciliación 0–4 ↔ 0–3', async () => {
    const r = await request(app)
      .get('/indicadores/niveles-soporte')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(r.status).toBe(200);
    expect(r.body.length).toBe(5);                          // 0,1,2,3,4
    const byN04 = Object.fromEntries(r.body.map(n => [n.nivel_04, n]));
    expect(byN04[0].nivel_03).toBe(0);
    expect(byN04[1].nivel_03).toBe(1);
    expect(byN04[2].nivel_03).toBe(2);                     // Soporte Técnico → Ingenieros
    expect(byN04[3].nivel_03).toBe(2);                     // Ingenieros → Ingenieros (colapsa)
    expect(byN04[4].nivel_03).toBe(3);                     // Externo → Proveedores
    expect(byN04[3].siguiente_escalamiento).toBe(4);
    expect(byN04[4].siguiente_escalamiento).toBe(null);    // tope
  });

  test('reapertura resetea fecha_resolucion y cuenta en reaperturas', async () => {
    // Crear ticket resuelto
    const { rows: tt } = await pool.query(
      `INSERT INTO ticket (titulo, descripcion, solicitante_id, creador_id,
         servicio_n2_id, servicio_n1_id, tipo_ticket_id, proceso_id, cola_id,
         estado_id, canal_id, motivo_sin_ci, fecha_creacion,
         fecha_primera_atencion, fecha_resolucion)
       SELECT 'P17-R-${ts}', 'test', (SELECT id FROM usuario WHERE login='admin'),
         (SELECT id FROM usuario WHERE login='admin'),
         (SELECT id FROM servicio_n2 WHERE estado<>'inactivo' LIMIT 1),
         (SELECT id FROM servicio_n1 LIMIT 1),
         (SELECT id FROM tipo_ticket WHERE codigo='incidente'),
         (SELECT id FROM proceso WHERE codigo='incidentes'),
         (SELECT id FROM cola WHERE codigo='IND-COLA'),
         (SELECT id FROM ticket_estado WHERE codigo='resuelto'),
         (SELECT id FROM ticket_canal WHERE codigo='portal'),
         'sin CI', now() - interval '30 minutes',
         now() - interval '20 minutes', now() - interval '10 minutes'
       RETURNING id`
    );
    const rid = tt[0].id;
    await pool.query(`UPDATE ticket SET fecha_cierre = now() - interval '5 minutes',
      estado_id = (SELECT id FROM ticket_estado WHERE codigo='cerrado') WHERE id = $1`, [rid]);

    // Reabrir
    const r = await request(app).post(`/tickets/${rid}/reabrir`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ motivo: 'test reapertura' });
    expect(r.status).toBe(200);

    const { rows: chk } = await pool.query(
      `SELECT estado_id, fecha_resolucion, fecha_cierre, reaperturas
         FROM ticket WHERE id = $1`, [rid]);
    expect(chk[0].fecha_resolucion).toBeNull();
    expect(chk[0].fecha_cierre).toBeNull();
    expect(chk[0].reaperturas).toBe(1);
  });
});
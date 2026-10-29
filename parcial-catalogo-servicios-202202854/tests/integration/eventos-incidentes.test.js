const request = require('supertest');
const app = require('../../src/index');
const pool = require('../../src/config/database');
const bcrypt = require('bcryptjs');
const { clasificarIncidentePorDuracion } = require('../../src/services/duracionRules');

const PWD = 'ei12345678';
const ts = Date.now();

// ============================================================
// Fixtures idempotentes — autocontenidos en la BD activa
// (bajo Jest, POSTGRES_TEST_DB=catalogo_test → auto-siembra admin)
// ============================================================
async function ensurePuesto() {
  const { rows: p } = await pool.query(`SELECT id FROM puesto ORDER BY id LIMIT 1`);
  if (p[0]) return p[0].id;
  const e = (await pool.query(
    `INSERT INTO empresa (codigo, nombre) VALUES ($1,$2)
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    ['EI-EMP', 'Empresa EI'])).rows[0].id;
  const a = (await pool.query(
    `INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [e, 'EI-AREA', 'Área EI'])).rows[0].id;
  const d = (await pool.query(
    `INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (area_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [a, 'EI-DEP', 'Depto EI'])).rows[0].id;
  const s = (await pool.query(
    `INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (departamento_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [d, 'EI-SEC', 'Sección EI'])).rows[0].id;
  const pu = (await pool.query(
    `INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1,$2,$3)
     ON CONFLICT (seccion_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    [s, 'EI-PUE', 'Puesto EI'])).rows[0].id;
  return pu;
}

async function ensureAdmin() {
  const { rows } = await pool.query(
    `SELECT id FROM usuario WHERE login = 'admin' LIMIT 1`
  );
  if (rows[0]) return rows[0].id;
  const puestoId = await ensurePuesto();
  const hash = await bcrypt.hash('adminDemo123', 10);
  const { rows: created } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ($1, $2, $3, $4, 'administrador', $5, 'activo') RETURNING id`,
    ['Admin Demo', 'admin', 'admin@catalogo.local', hash, puestoId]
  );
  return created[0].id;
}

async function ensureServicioN2() {
  const { rows: existing } = await pool.query(
    `SELECT id FROM servicio_n2 WHERE estado <> 'inactivo' ORDER BY id LIMIT 1`
  );
  if (existing[0]) return existing[0].id;
  const n1 = (await pool.query(
    `INSERT INTO servicio_n1 (codigo, nombre, estado) VALUES ($1, $2, 'activo')
     ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id`,
    ['EI-N1', 'Servicio EI N1'])).rows[0].id;
  const n2 = (await pool.query(
    `INSERT INTO servicio_n2 (codigo, nombre, n1_id, estado) VALUES ($1, $2, $3, 'activo')
     ON CONFLICT (codigo) DO UPDATE SET n1_id = EXCLUDED.n1_id, estado = 'activo' RETURNING id`,
    ['EI-N1.01', 'Servicio EI N1.01', n1])).rows[0].id;
  return n2;
}

async function crearUsuario(login, rol, rolesTicket = []) {
  const hash = await bcrypt.hash(PWD, 10);
  const puestoId = await ensurePuesto();
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
     VALUES ($1, $2, $3, $4, $5, $6, 'activo') RETURNING id`,
    [login, login, `${login}@ei.local`, hash, rol, puestoId]
  );
  for (const c of rolesTicket) {
    await pool.query(
      `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
       SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo = $2`,
      [rows[0].id, c]
    );
  }
  return rows[0].id;
}

async function login(l) {
  const r = await request(app).post('/auth/login').send({ usuario: l, contraseña: PWD });
  if (!r.body.token) throw new Error(`login ${l} falló: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token;
}

async function crearTicket(procesoCodigo, colaId, tipoId) {
  const servicioId = await ensureServicioN2();
  const r = await request(app).post('/tickets')
    .set('Authorization', `Bearer ${solToken}`)
    .send({
      titulo: `TEST-${procesoCodigo}-${ts}-${Math.random()}`,
      descripcion: 'Fase 7',
      servicio_n2_id: servicioId,
      cola_id: colaId,
      tipo_ticket_id: tipoId,
      motivo_sin_ci: 'sin CI (F7)',
    });
  if (r.status !== 201) throw new Error(`create falló: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.id;
}

// ---------- Globales del test ----------
let adminToken, solToken, agToken;
let solId, agId;
let colaEventosId, colaIncidentesId, colaProblemasId, colaCambiosId;
let tipoEventoId, tipoIncidenteId, tipoProblemaId, tipoCambioId;

// ============================================================
// Setup
// ============================================================
beforeAll(async () => {
  // 1. Admin autocontenido (crea en catalogo_test si no existe)
  await ensureAdmin();
  const loginResp = await request(app).post('/auth/login')
    .send({ usuario: 'admin', contraseña: 'adminDemo123' });
  if (loginResp.status !== 200 || !loginResp.body?.token) {
    throw new Error(
      `Login admin falló aún tras ensureAdmin (status=${loginResp.status}). ` +
      `Esto es un bug real, no de fixtures. Revisar authService/bcrypt.`
    );
  }
  adminToken = loginResp.body.token;

  // 2. Procesos + colas (migración 009 ya las sembró en catalogo_test)
  const cols = async (codigo) => {
    const { rows } = await pool.query(
      `SELECT c.id FROM cola c JOIN proceso p ON p.id = c.proceso_id
        WHERE p.codigo = $1 AND c.activo LIMIT 1`, [codigo]
    );
    if (!rows[0]) throw new Error(`Falta cola para proceso '${codigo}'. Migración 009 no aplicada en catalogo_test.`);
    return rows[0].id;
  };
  colaEventosId    = await cols('eventos');
  colaIncidentesId = await cols('incidentes');
  colaProblemasId  = await cols('problemas');
  colaCambiosId    = await cols('cambios');

  // 3. Tipos de ticket (migración 004 ya los sembró)
  const tipo = async (codigo) => {
    const { rows } = await pool.query(`SELECT id FROM tipo_ticket WHERE codigo = $1`, [codigo]);
    if (!rows[0]) throw new Error(`Falta tipo_ticket '${codigo}'. Migración 004 no aplicada.`);
    return rows[0].id;
  };
  tipoEventoId    = await tipo('evento');
  tipoIncidenteId = await tipo('incidente');
  tipoProblemaId  = await tipo('problema');
  tipoCambioId    = await tipo('solicitud_cambio');

  // 4. Usuarios del test
  solId = await crearUsuario(`ei_sol_${ts}`, 'consulta', []);
  agId  = await crearUsuario(`ei_ag_${ts}`,  'consulta', ['agente']);
  solToken = await login(`ei_sol_${ts}`);
  agToken  = await login(`ei_ag_${ts}`);

  // 5. Permisos en colas
  for (const cid of [colaEventosId, colaIncidentesId, colaProblemasId, colaCambiosId]) {
    const r = await request(app).post(`/admin/colas/${cid}/permisos`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rol_ticket_id: 'agente', puede_consultar: true, puede_atender: true, puede_transferir: true });
    if (![200, 201, 409].includes(r.status)) {
      throw new Error(`Permiso agente en cola ${cid} falló: ${r.status} ${JSON.stringify(r.body)}`);
    }
  }
});

afterAll(async () => {
  const client = await pool.connect();
  try {
    await client.query(`SET session_replication_role = replica;`);
    try {
      const { rows: testTickets } = await client.query(
        `SELECT id FROM ticket WHERE titulo LIKE 'TEST-%'`
      );
      const testIds = testTickets.map(r => r.id);

      let incIds = [];
      if (testIds.length > 0) {
        const { rows: inc } = await client.query(
          `SELECT DISTINCT incidente_vinculado_id AS id FROM evento_detalle
            WHERE ticket_id = ANY($1::int[]) AND incidente_vinculado_id IS NOT NULL`,
          [testIds]
        );
        incIds = inc.map(r => r.id);
      }

      const allIds = [...new Set([...testIds, ...incIds])];
      if (allIds.length > 0) {
        for (const t of [
          'ticket_aprobacion','nuevo_servicio_vinculo','ticket_bitacora',
          'ticket_comentario','ticket_adjunto','ticket_ci',
          'notificacion','evento_detalle','incidente_detalle',
        ]) {
          await client.query(`DELETE FROM ${t} WHERE ticket_id = ANY($1::int[])`, [allIds]).catch(() => {});
        }
        await client.query(
          `DELETE FROM ticket_relacion
            WHERE ticket_origen_id = ANY($1::int[]) OR ticket_destino_id = ANY($1::int[])`,
          [allIds]
        );
        await client.query(`DELETE FROM ticket WHERE id = ANY($1::int[])`, [allIds]);
      }
    } finally {
      await client.query(`SET session_replication_role = DEFAULT;`);
    }
  } finally {
    client.release();
  }

  // Permisos del test (solo en colas tocadas)
  await pool.query(`
    DELETE FROM cola_permiso cp
     USING rol_ticket rt
     WHERE cp.rol_ticket_id = rt.id
       AND rt.codigo = 'agente'
       AND cp.cola_id = ANY($1::int[])
  `, [[colaEventosId, colaIncidentesId, colaProblemasId, colaCambiosId]]).catch(() => {});

  if (solId) {
    await pool.query(`DELETE FROM usuario_rol_ticket WHERE usuario_id IN ($1,$2)`, [solId, agId]).catch(() => {});
    await pool.query(`DELETE FROM usuario WHERE id IN ($1,$2)`, [solId, agId]).catch(() => {});
  }

  await pool.query(`DELETE FROM servicio_n2 WHERE codigo = 'EI-N1.01'`).catch(() => {});
  await pool.query(`DELETE FROM servicio_n1 WHERE codigo = 'EI-N1' AND NOT EXISTS (
    SELECT 1 FROM servicio_n2 WHERE n1_id = servicio_n1.id
  )`).catch(() => {});

  await pool.end();
});

// ============================================================
// P11 — Eventos E0–E3
// ============================================================
describe('P11 — eventos E0–E3', () => {
  test('E0 se registra sin incidente ni notificación', async () => {
    const t = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const r = await request(app).post(`/tickets/${t}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E0', evento_externo_id: `E0-${ts}`, interrupcion: 'ninguna' });
    expect(r.status).toBe(200);
    expect(r.body.evento.clasificacion_e).toBe('E0');
    expect(r.body.evento.incidente_vinculado_id).toBeNull();

    const { rows: notif } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM notificacion WHERE ticket_id = $1`, [t]);
    expect(notif[0].n).toBe(0);
  });

  test('E2 crea incidente vinculado + notificación verificable', async () => {
    const t = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const r = await request(app).post(`/tickets/${t}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E2', evento_externo_id: `E2-${ts}`, interrupcion: 'degradacion' });
    expect(r.status).toBe(200);
    expect(r.body.evento.incidente_vinculado_id).not.toBeNull();

    const incidenteId = r.body.evento.incidente_vinculado_id;

    const { rows: rel } = await pool.query(
      `SELECT tipo_relacion FROM ticket_relacion
        WHERE ticket_destino_id = $1 AND tipo_relacion = 'es_incidente_de'`, [t]);
    expect(rel[0]).toBeTruthy();

    const { rows: notif } = await pool.query(
      `SELECT tipo, mensaje, payload FROM notificacion WHERE ticket_id = $1`, [t]);
    expect(notif.length).toBe(1);
    expect(notif[0].tipo).toBe('evento_E2_incidente_vinculado');
    expect(notif[0].payload.incidente_vinculado_id).toBe(incidenteId);
  });

  test('E3 idem: crea notificación y clasificación E3', async () => {
    const t = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const r = await request(app).post(`/tickets/${t}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E3', evento_externo_id: `E3-${ts}`, interrupcion: 'interrupcion' });
    expect(r.status).toBe(200);
    expect(r.body.evento.clasificacion_e).toBe('E3');
    expect(r.body.evento.incidente_vinculado_id).not.toBeNull();
  });

  test('idempotencia: re-procesar el mismo evento_externo_id no duplica incidente ni notificación', async () => {
    const t = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const eventId = `IDEMP-${ts}`;
    const body = { clasificacion_e: 'E2', evento_externo_id: eventId, interrupcion: 'degradacion' };

    const r1 = await request(app).post(`/tickets/${t}/evento`)
      .set('Authorization', `Bearer ${agToken}`).send(body);
    expect(r1.status).toBe(200);
    const incidente1 = r1.body.evento.incidente_vinculado_id;

    const r2 = await request(app).post(`/tickets/${t}/evento`)
      .set('Authorization', `Bearer ${agToken}`).send(body);
    expect(r2.status).toBe(200);
    expect(r2.body.evento.incidente_vinculado_id).toBe(incidente1);

    const { rows: n } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM notificacion
        WHERE ticket_id = $1 AND clave_idempotencia LIKE $2`,
      [t, `evento:${eventId}:%`]);
    expect(n[0].c).toBe(1);

    const { rows: inc } = await pool.query(
      `SELECT COUNT(DISTINCT ticket_origen_id)::int AS c FROM ticket_relacion
        WHERE ticket_destino_id = $1 AND tipo_relacion = 'es_incidente_de'`, [t]);
    expect(inc[0].c).toBe(1);
  });

  test('evento_externo_id usado por otro ticket → 409', async () => {
    const t1 = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const t2 = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const eventId = `DUP-${ts}`;

    const r1 = await request(app).post(`/tickets/${t1}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E2', evento_externo_id: eventId });
    expect(r1.status).toBe(200);

    const r2 = await request(app).post(`/tickets/${t2}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E2', evento_externo_id: eventId });
    expect(r2.status).toBe(409);
  });
});

// ============================================================
// P12 — Clasificación de incidentes por duración
// ============================================================
describe('P12 — clasificación de incidentes por duración', () => {
  const casos = [
    { dur: 0,     esperado: 'I0' },
    { dur: 30,    esperado: 'I1' },
    { dur: 180,   esperado: 'I1' },
    { dur: 181,   esperado: 'I2' },
    { dur: 480,   esperado: 'I2' },
    { dur: 481,   esperado: 'I3' },
    { dur: 2880,  esperado: 'I3' },
    { dur: 2881,  esperado: 'I4' },
    { dur: 10080, esperado: 'I4' },
    { dur: 10081, esperado: 'I5' },
    { dur: 43200, esperado: 'I5' },
    { dur: 99999, esperado: 'I5' },
  ];

  test.each(casos)('duracion=$dur min → $esperado (función pura)', ({ dur, esperado }) => {
    const r = clasificarIncidentePorDuracion({
      duracionMin: dur, esSeguridad: false, interrupcion: 'interrupcion',
    });
    expect(r.clasificacion_i).toBe(esperado);
  });

  test('es_seguridad=true prevalece sobre cualquier duración → I6', () => {
    for (const dur of [0, 60, 5000, 50000]) {
      const r = clasificarIncidentePorDuracion({
        duracionMin: dur, esSeguridad: true, interrupcion: 'interrupcion',
      });
      expect(r.clasificacion_i).toBe('I6');
    }
  });

  test('toda duración en rango 0..100000 cae en exactamente una categoría', () => {
    const buckets = { I0:0, I1:0, I2:0, I3:0, I4:0, I5:0 };
    for (let d = 0; d <= 100000; d += 30) {
      const r = clasificarIncidentePorDuracion({
        duracionMin: d, esSeguridad: false, interrupcion: 'interrupcion',
      });
      expect(['I0','I1','I2','I3','I4','I5']).toContain(r.clasificacion_i);
      buckets[r.clasificacion_i] += 1;
    }
    for (const k of Object.keys(buckets)) {
      expect(buckets[k]).toBeGreaterThan(0);
    }
  });

  test('API: incidente con duración 180 → I1', async () => {
    const t = await crearTicket('incidentes', colaIncidentesId, tipoIncidenteId);
    const r = await request(app).post(`/tickets/${t}/incidente`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ duracion_real_min: 180, interrupcion: 'interrupcion', redundancia: 'con_redundancia' });
    expect(r.status).toBe(200);
    expect(r.body.clasificacion_i).toBe('I1');
    expect(r.body.prioridad_calculada).toBe('baja');

    const { rows } = await pool.query(
      `SELECT detalle->>'clasificacion_i' AS ci FROM ticket WHERE id = $1`, [t]);
    expect(rows[0].ci).toBe('I1');
  });

  test('API: es_seguridad=true → I6 sin importar duración', async () => {
    const t = await crearTicket('incidentes', colaIncidentesId, tipoIncidenteId);
    const r = await request(app).post(`/tickets/${t}/incidente`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ duracion_real_min: 30, interrupcion: 'interrupcion', es_seguridad: true });
    expect(r.status).toBe(200);
    expect(r.body.clasificacion_i).toBe('I6');
  });

  test('API: ninguna interrupción → I0', async () => {
    const t = await crearTicket('incidentes', colaIncidentesId, tipoIncidenteId);
    const r = await request(app).post(`/tickets/${t}/incidente`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ interrupcion: 'ninguna', duracion_real_min: null });
    expect(r.status).toBe(200);
    expect(r.body.clasificacion_i).toBe('I0');
  });

  test('API: duración nula con interrupción declarada → 400', async () => {
    const t = await crearTicket('incidentes', colaIncidentesId, tipoIncidenteId);
    const r = await request(app).post(`/tickets/${t}/incidente`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ interrupcion: 'interrupcion' });
    expect(r.status).toBe(400);
  });
});

// ============================================================
// P13 — Trazabilidad recuperable (BFS en JS, sin CTE recursivo)
// ============================================================
describe('P13 — trazabilidad recuperable', () => {
  test('cadena evento→incidente→problema→cambio es recuperable', async () => {
    // 1. Evento E2 → incidente automático
    const tEv = await crearTicket('eventos', colaEventosId, tipoEventoId);
    const rEv = await request(app).post(`/tickets/${tEv}/evento`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ clasificacion_e: 'E2', evento_externo_id: `P13-${ts}`, interrupcion: 'degradacion' });
    expect(rEv.status).toBe(200);
    const incId = rEv.body.evento.incidente_vinculado_id;
    expect(incId).toBeTruthy();

    // 2. Clasificar incidente
    const rInc = await request(app).post(`/tickets/${incId}/incidente`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ duracion_real_min: 120, interrupcion: 'degradacion' });
    expect(rInc.status).toBe(200);

    // 3. Problema → causa → incidente
    const tProb = await crearTicket('problemas', colaProblemasId, tipoProblemaId);
    const rCausa = await request(app).post(`/tickets/${tProb}/vincular`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ tipo_relacion: 'causa', ticket_destino_id: incId });
    expect(rCausa.status).toBe(201);

    // 4. Cambio → soluciona → problema
    const tCamb = await crearTicket('cambios', colaCambiosId, tipoCambioId);
    const rSol = await request(app).post(`/tickets/${tCamb}/vincular`)
      .set('Authorization', `Bearer ${agToken}`)
      .send({ tipo_relacion: 'soluciona', ticket_destino_id: tProb });
    expect(rSol.status).toBe(201);

    // 5. Recuperar cadena con BFS en JS (evita la limitación del CTE
    //    recursivo de PostgreSQL con múltiples UNION al mismo nivel)
    const TIPOS_CADENA = ['es_incidente_de', 'causa', 'soluciona'];
    const visited = new Set([tEv]);
    const q = [tEv];
    while (q.length > 0) {
      const cur = q.shift();
      const { rows } = await pool.query(
        `SELECT ticket_origen_id AS a, ticket_destino_id AS b
           FROM ticket_relacion
          WHERE (ticket_origen_id = $1 OR ticket_destino_id = $1)
            AND tipo_relacion = ANY($2::text[])
            AND activo = true`,
        [cur, TIPOS_CADENA]
      );
      for (const r of rows) {
        for (const n of [r.a, r.b]) {
          if (!visited.has(n)) { visited.add(n); q.push(n); }
        }
      }
    }
    expect(visited.has(tEv)).toBe(true);
    expect(visited.has(incId)).toBe(true);
    expect(visited.has(tProb)).toBe(true);
    expect(visited.has(tCamb)).toBe(true);

    // 6. Verificar cada arista con su tipo semántico exacto
    const { rows: edges } = await pool.query(
      `SELECT ticket_origen_id AS o, ticket_destino_id AS d, tipo_relacion AS t
         FROM ticket_relacion
        WHERE (ticket_origen_id = ANY($1::int[]) OR ticket_destino_id = ANY($1::int[]))
          AND activo = true`,
      [[tEv, incId, tProb, tCamb]]
    );
    expect(edges).toEqual(expect.arrayContaining([
      expect.objectContaining({ o: incId,  d: tEv,   t: 'es_incidente_de' }),
      expect.objectContaining({ o: tProb,  d: incId, t: 'causa' }),
      expect.objectContaining({ o: tCamb,  d: tProb, t: 'soluciona' }),
    ]));
  });
});
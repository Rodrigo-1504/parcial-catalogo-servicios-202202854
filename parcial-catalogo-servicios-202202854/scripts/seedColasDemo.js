#!/usr/bin/env node
/**
 * Crea:
 *   - agente1, agente2 (rol='consulta' + rol_ticket='agente')
 *   - aprobador      (rol='consulta' + rol_ticket='aprobador' + 'agente')
 *   - permisos de cola:
 *       * rol='consulta'   → solo puede_consultar (base)
 *       * rol_ticket='agente' → puede_atender/transferir en TODAS las colas
 *       * usuario agente1 → puede_administrar=false, atender=true (user-specific demo)
 *   Idempotente.
 */
const pool = require('../src/config/database');
const bcrypt = require('bcryptjs');

const DEMO_PWD = 'demoAgente123';

async function ensureUsuario(client, { nombre, login, email, rol, rol_ticket_codigos = [] }) {
  const hash = await bcrypt.hash(DEMO_PWD, 10);
  const { rows: puesto } = await client.query(`SELECT id FROM puesto ORDER BY id LIMIT 1`);
  if (!puesto[0]) throw new Error('No hay puestos; ejecute primero npm run seed');

  const { rows: existing } = await client.query(`SELECT id FROM usuario WHERE login = $1`, [login]);
  let userId;
  if (existing[0]) {
    userId = existing[0].id;
    await client.query(
      `UPDATE usuario SET password_hash=$1, rol=$2, estado='activo' WHERE id=$3`,
      [hash, rol, userId]
    );
  } else {
    const { rows } = await client.query(
      `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
       VALUES ($1, $2, $3, $4, $5, $6, 'activo') RETURNING id`,
      [nombre, login, email, hash, rol, puesto[0].id]
    );
    userId = rows[0].id;
  }
  for (const codigo of rol_ticket_codigos) {
    await client.query(
      `INSERT INTO usuario_rol_ticket (usuario_id, rol_ticket_id, activo)
       SELECT $1, rt.id, true FROM rol_ticket rt WHERE rt.codigo = $2
       ON CONFLICT (usuario_id, rol_ticket_id) DO UPDATE SET activo = true`,
      [userId, codigo]
    );
  }
  return userId;
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Usuarios
    const agente1 = await ensureUsuario(client, {
      nombre: 'Agente Uno', login: 'agente1', email: 'agente1@demo.local',
      rol: 'consulta', rol_ticket_codigos: ['agente'],
    });
    const agente2 = await ensureUsuario(client, {
      nombre: 'Agente Dos', login: 'agente2', email: 'agente2@demo.local',
      rol: 'consulta', rol_ticket_codigos: ['agente'],
    });
    const aprobador = await ensureUsuario(client, {
      nombre: 'Aprobador Demo', login: 'aprobador', email: 'aprobador@demo.local',
      rol: 'consulta', rol_ticket_codigos: ['agente', 'aprobador'],
    });

    console.log(`agente1    = ${agente1}`);
    console.log(`agente2    = ${agente2}`);
    console.log(`aprobador  = ${aprobador}`);

    // Permisos por rol_ticket = 'agente' en TODAS las colas activas
    const { rows: colas } = await client.query(`SELECT id, codigo FROM cola WHERE activo = true`);
    for (const cola of colas) {
      await client.query(
        `INSERT INTO cola_permiso
           (cola_id, rol_ticket_id, puede_consultar, puede_atender, puede_transferir,
            puede_aprobar, puede_administrar, activo)
         SELECT $1, rt.id, true, true, true, false, false, true
           FROM rol_ticket rt WHERE rt.codigo = 'agente'
         ON CONFLICT (cola_id, rol_ticket_id) WHERE rol_ticket_id IS NOT NULL
         DO UPDATE
           SET puede_consultar=true, puede_atender=true, puede_transferir=true, activo=true`,
        [cola.id]
      );
      await client.query(
        `INSERT INTO cola_permiso
           (cola_id, rol_ticket_id, puede_consultar, puede_atender, puede_transferir,
            puede_aprobar, puede_administrar, activo)
         SELECT $1, rt.id, true, true, true, true, false, true
           FROM rol_ticket rt WHERE rt.codigo = 'aprobador'
         ON CONFLICT (cola_id, rol_ticket_id) WHERE rol_ticket_id IS NOT NULL
         DO UPDATE
           SET puede_consultar=true, puede_atender=true, puede_transferir=true,
               puede_aprobar=true, activo=true`,
        [cola.id]
      );
    }
    console.log(`Permisos de rol_ticket aplicados a ${colas.length} colas`);

    await client.query('COMMIT');
    console.log('✓ Seed de colas demo completado');
    console.log(`Credenciales: agente1 / agente2 / aprobador — contraseña: ${DEMO_PWD}`);
    process.exit(0);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
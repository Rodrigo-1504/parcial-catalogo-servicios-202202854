#!/usr/bin/env node
/**
 * Generador determinista de dispositivos CMDB.
 *
 * Uso:
 *   SEED=42 CMDB_DEVICES=5000 node scripts/generateCmdb.js
 *   docker compose exec -e SEED=42 app node scripts/generateCmdb.js
 *
 * Idempotente: misma SEED = mismo conjunto de `codigo` = no duplica.
 * NO borra datos: para eliminar los generados usar scripts/cleanCmdbGenerated.js.
 */
const pool = require('../src/config/database');

const SEED = parseInt(process.env.SEED || '20261028', 10);
const TARGET = Math.max(parseInt(process.env.CMDB_DEVICES || '5000', 10), 5000);
const CODIGO_PREFIX = 'GEN';

if (!Number.isFinite(SEED) || SEED < 0) {
  console.error(`SEED inválida: ${process.env.SEED}`);
  process.exit(1);
}

// ---------- PRNG determinista (mulberry32) ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pad = (n, width) => String(n).padStart(width, '0');

function fechaHaceDias(dias) {
  // Fecha base fija para determinismo (no dependemos de today())
  const base = new Date(Date.UTC(2026, 9, 28));
  base.setUTCDate(base.getUTCDate() - dias);
  return base.toISOString().slice(0, 10);
}

// ---------- Diccionarios ----------
const HW_NOMBRES      = ['Servidor', 'Estación de trabajo', 'Switch', 'Router', 'Firewall', 'Impresora'];
const HW_FABRICANTES  = ['Dell', 'HP', 'Cisco', 'Lenovo', 'Fortinet'];
const HW_MODELOS      = ['PowerEdge R740', 'ProLiant DL380', 'Catalyst 9300', 'ThinkSystem SR650', 'FortiGate 100F'];
const SW_NOMBRES      = ['Aplicación', 'Base de datos', 'Servicio web', 'Middleware', 'Repositorio'];
const SW_FABRICANTES  = ['Microsoft', 'Oracle', 'PostgreSQL', 'Red Hat', 'Elastic'];
const SW_EDICIONES    = ['Standard', 'Enterprise', 'Community', 'Professional'];
const ESTADOS         = ['Activo', 'Activo', 'Activo', 'En mantenimiento', 'Reservado']; // ponderado
const SEGURIDADES     = ['Alto', 'Medio'];      // solo valores observados en CMDB.xlsx
const CUMPLIMIENTOS   = ['Cumple'];             // solo valor observado
const ESTADOS_CONF    = ['Aprobado'];           // solo valor observado

// Definiciones por tipo de CI (upsert idempotente por clasificacion)
const DEF_HW = [
  { nombre: 'Fabricante',        tipo_dato: 'texto',  requerido: true,  orden: 1 },
  { nombre: 'Modelo',            tipo_dato: 'texto',  requerido: true,  orden: 2 },
  { nombre: 'Dirección MAC',     tipo_dato: 'texto',  requerido: false, orden: 3 },
  { nombre: 'Rack / Posición',   tipo_dato: 'texto',  requerido: false, orden: 4 },
];
const DEF_SW = [
  { nombre: 'Fabricante',              tipo_dato: 'texto',  requerido: true,  orden: 1 },
  { nombre: 'Edición',                 tipo_dato: 'texto',  requerido: false, orden: 2 },
  { nombre: 'Cantidad de instalaciones', tipo_dato: 'numero', requerido: false, orden: 3 },
];

// ---------- Helpers ----------
function generarAtributos(tipoCodigo, index) {
  if (tipoCodigo === 'Hardware') {
    return [
      { nombre: 'Fabricante',      valor: pick(HW_FABRICANTES) },
      { nombre: 'Modelo',          valor: pick(HW_MODELOS) },
      { nombre: 'Dirección MAC',   valor: `AA:BB:CC:${pad(index % 256, 2)}:${pad(randInt(0, 255), 2)}:${pad(randInt(0, 255), 2)}` },
      { nombre: 'Rack / Posición', valor: `R-${pad(randInt(1, 40), 2)}-U-${pad(randInt(1, 42), 2)}` },
    ];
  }
  return [
    { nombre: 'Fabricante',                valor: pick(SW_FABRICANTES) },
    { nombre: 'Edición',                   valor: pick(SW_EDICIONES) },
    { nombre: 'Cantidad de instalaciones', valor: String(randInt(1, 500)) },
  ];
}

// ---------- Main ----------
async function main() {
  const client = await pool.connect();
  try {
    console.log('=== GENERADOR CMDB ===');
    console.log(`SEED: ${SEED}`);
    console.log(`Objetivo: ${TARGET} dispositivos`);
    console.log('');

    // 1) Cargar catálogos existentes
    const { rows: clasificaciones } = await client.query(
      `SELECT c.id, c.codigo, c.nombre, c.nivel, c.tipo_ci_id, t.codigo AS tipo_codigo
         FROM cmdb_clasificacion c
         JOIN cmdb_tipo_ci t ON t.id = c.tipo_ci_id
        WHERE c.activo = true
        ORDER BY c.nivel, c.codigo`
    );
    if (clasificaciones.length === 0) {
      throw new Error('No hay clasificaciones activas. Cargar la jerarquía CMDB primero.');
    }

    const { rows: secciones } = await client.query(
      `SELECT id, codigo, nombre FROM seccion WHERE estado = 'activo' ORDER BY id`
    );
    const { rows: usuarios } = await client.query(
      `SELECT id, nombre FROM usuario WHERE estado = 'activo' ORDER BY id`
    );
    const { rows: servicios } = await client.query(
      `SELECT id, codigo, nombre FROM servicio_n2 WHERE estado = 'activo' ORDER BY id`
    );

    console.log(`Clasificaciones activas: ${clasificaciones.length}`);
    console.log(`Secciones (ubicaciones) : ${secciones.length}`);
    console.log(`Usuarios (responsables) : ${usuarios.length}`);
    console.log(`Servicios N2 (catálogo) : ${servicios.length}`);
    console.log('');

    if (secciones.length === 0) {
      console.warn('⚠️  No hay secciones: los CI quedarán con ubicación NULL.');
    }
    if (usuarios.length === 0) {
      console.warn('⚠️  No hay usuarios: los CI quedarán sin responsable (NULL).');
    }

    // 2) Distribución por clasificación (peso: HW 70 %, SW 30 %)
    const pesoPorTipo = { Hardware: 7, Software: 3 };
    const pesos = clasificaciones.map(c => pesoPorTipo[c.tipo_codigo] || 1);
    const totalPeso = pesos.reduce((a, b) => a + b, 0);
    const cuotas = clasificaciones.map((c, i) => ({
      clasificacion: c,
      cuota: Math.round((TARGET * pesos[i]) / totalPeso),
    }));
    const sumaCuotas = cuotas.reduce((s, x) => s + x.cuota, 0);
    if (sumaCuotas !== TARGET) cuotas[0].cuota += (TARGET - sumaCuotas);

    // 3) Definiciones de atributos (idempotente por clasificación)
    for (const c of clasificaciones) {
      const defs = c.tipo_codigo === 'Hardware' ? DEF_HW : DEF_SW;
      for (const d of defs) {
        await client.query(
          `INSERT INTO cmdb_atributo_definicion
             (clasificacion_id, nombre, tipo_dato, requerido, orden, activo)
           VALUES ($1, $2, $3, $4, $5, true)
           ON CONFLICT (clasificacion_id, nombre) DO NOTHING`,
          [c.id, d.nombre, d.tipo_dato, d.requerido, d.orden]
        );
      }
    }

    // 4) Generar dispositivos
    let index = 0;
    let insertados = 0;
    let actualizados = 0;

    for (const { clasificacion, cuota } of cuotas) {
      const esHW = clasificacion.tipo_codigo === 'Hardware';

      for (let k = 0; k < cuota; k++) {
        index += 1;
        const codigo = `${CODIGO_PREFIX}-${SEED}-${pad(index, 6)}`;

        const nombreBase = esHW ? pick(HW_NOMBRES) : pick(SW_NOMBRES);
        const nombre = `${nombreBase} ${pad(index, 4)}`;

        const ubicacionFinal = secciones.length > 0
          ? (() => { const s = pick(secciones); return `${s.codigo} — ${s.nombre}`; })()
          : null;
        const propietario = usuarios.length > 0 ? pick(usuarios).nombre : null;

        const fechaAdq = fechaHaceDias(randInt(30, 1095));
        const estado = pick(ESTADOS);
        const seguridad = pick(SEGURIDADES);
        const cumplimiento = pick(CUMPLIMIENTOS);
        const estadoConf = pick(ESTADOS_CONF);
        const numeroSerie = `SN-${SEED}-${pad(index, 6)}`;
        const version = esHW
          ? `fw-${randInt(1, 5)}.${randInt(0, 9)}.${randInt(0, 9)}`
          : `v${randInt(1, 9)}.${randInt(0, 20)}.${randInt(0, 99)}`;
        const numeroLicencia = esHW ? null : `LIC-${SEED}-${pad(index, 6)}`;
        const fechaVencimiento = esHW ? null : fechaHaceDias(-randInt(30, 730)); // futuro

        const upsert = await client.query(
          `INSERT INTO cmdb_ci (
             codigo, nombre, clasificacion_id, descripcion, numero_serie, version,
             fecha_adquisicion, estado_actual, ubicacion_fisica, propietario_responsable,
             niveles_seguridad, cumplimiento, estado_configuracion,
             numero_licencia, fecha_vencimiento, activo
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true)
           ON CONFLICT (codigo) DO UPDATE SET
             nombre = EXCLUDED.nombre,
             clasificacion_id = EXCLUDED.clasificacion_id,
             descripcion = EXCLUDED.descripcion,
             numero_serie = EXCLUDED.numero_serie,
             version = EXCLUDED.version,
             fecha_adquisicion = EXCLUDED.fecha_adquisicion,
             estado_actual = EXCLUDED.estado_actual,
             ubicacion_fisica = EXCLUDED.ubicacion_fisica,
             propietario_responsable = EXCLUDED.propietario_responsable,
             niveles_seguridad = EXCLUDED.niveles_seguridad,
             cumplimiento = EXCLUDED.cumplimiento,
             estado_configuracion = EXCLUDED.estado_configuracion,
             numero_licencia = EXCLUDED.numero_licencia,
             fecha_vencimiento = EXCLUDED.fecha_vencimiento,
             activo = true,
             updated_at = now()
           RETURNING id, (xmax = 0) AS insertado`,
          [
            codigo, nombre, clasificacion.id,
            `Dispositivo generado (SEED=${SEED}, idx=${index})`,
            numeroSerie, version, fechaAdq, estado,
            ubicacionFinal, propietario,
            seguridad, cumplimiento, estadoConf,
            numeroLicencia, fechaVencimiento,
          ]
        );
        const ciId = upsert.rows[0].id;
        if (upsert.rows[0].insertado) insertados++; else actualizados++;

        // 5) Atributos coherentes con la clase
        for (const a of generarAtributos(clasificacion.tipo_codigo, index)) {
          await client.query(
            `INSERT INTO cmdb_atributo_valor (ci_id, definicion_id, valor)
             SELECT $1, d.id, $2
               FROM cmdb_atributo_definicion d
              WHERE d.clasificacion_id = $3 AND d.nombre = $4
             ON CONFLICT (ci_id, definicion_id) DO UPDATE
               SET valor = EXCLUDED.valor, updated_at = now()`,
            [ciId, a.valor, clasificacion.id, a.nombre]
          );
        }
      }
    }

    // 6) Reporte
    console.log('Clasificaciones usadas:');
    for (const { clasificacion, cuota } of cuotas) {
      console.log(`  ${clasificacion.codigo} (${clasificacion.nombre}): ${cuota}`);
    }
    console.log('');

    const porNivel = await client.query(
      `SELECT c.nivel, COUNT(ci.id)::int AS total
         FROM cmdb_ci ci
         JOIN cmdb_clasificacion c ON c.id = ci.clasificacion_id
        WHERE ci.codigo LIKE $1
        GROUP BY c.nivel
        ORDER BY c.nivel`,
      [`${CODIGO_PREFIX}-%`]
    );
    console.log('Distribución por nivel (solo generados):');
    for (const r of porNivel.rows) console.log(`  Nivel ${r.nivel}: ${r.total}`);
    console.log('');

    const porTipo = await client.query(
      `SELECT t.codigo AS tipo, COUNT(ci.id)::int AS total
         FROM cmdb_ci ci
         JOIN cmdb_clasificacion c ON c.id = ci.clasificacion_id
         JOIN cmdb_tipo_ci t ON t.id = c.tipo_ci_id
        WHERE ci.codigo LIKE $1
        GROUP BY t.codigo
        ORDER BY t.codigo`,
      [`${CODIGO_PREFIX}-%`]
    );
    console.log('Distribución por tipo de CI (solo generados):');
    for (const r of porTipo.rows) console.log(`  ${r.tipo}: ${r.total}`);
    console.log('');

    const totalGen = await client.query(
      `SELECT COUNT(*)::int AS total FROM cmdb_ci WHERE codigo LIKE $1`,
      [`${CODIGO_PREFIX}-%`]
    );
    const totalAll = await client.query(`SELECT COUNT(*)::int AS total FROM cmdb_ci`);

    console.log(`Total generados en BD : ${totalGen.rows[0].total}`);
    console.log(`Total CIs en BD (todos): ${totalAll.rows[0].total}`);
    console.log(`Inserts nuevos         : ${insertados}`);
    console.log(`Updates (ya existían)  : ${actualizados}`);
    console.log('');

    const ok = totalGen.rows[0].total >= 5000;
    console.log(ok
      ? `✓ ${totalGen.rows[0].total} >= 5000`
      : `✗ ${totalGen.rows[0].total} < 5000`);
    process.exit(ok ? 0 : 1);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
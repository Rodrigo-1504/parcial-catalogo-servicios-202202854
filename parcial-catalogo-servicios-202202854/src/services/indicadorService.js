const pool = require('../config/database');

const MIN = 60 * 1000;

/**
 * Calcula indicadores de UN ticket.
 * PURA: no toca la BD. Testeable con datos controlados.
 *
 * @param ticket {fecha_creacion, fecha_primera_atencion, fecha_resolucion, fecha_cierre,
 *               cola_objetivo_primera_atencion_min, cola_objetivo_resolucion_min, reaperturas}
 * @param pausas [{inicio, fin}] — fin=null = pausa abierta
 * @param now Date — inyectable para tests
 */
function calcularIndicadoresTicket(ticket, pausas = [], now = new Date()) {
  const creacion   = new Date(ticket.fecha_creacion);
  const primera    = ticket.fecha_primera_atencion ? new Date(ticket.fecha_primera_atencion) : null;
  const resolucion = ticket.fecha_resolucion ? new Date(ticket.fecha_resolucion) : null;
  const cierre     = ticket.fecha_cierre ? new Date(ticket.fecha_cierre) : null;

  // Pausas cerradas: cuentan siempre
  const pausasCerradas = pausas.filter(p => p.fin !== null);
  const pausasTotalesMin = pausasCerradas.reduce((s, p) =>
    s + (new Date(p.fin) - new Date(p.inicio)) / MIN, 0);

  // Pausa abierta: solo cuenta si el ticket está abierto
  const pausaAbiertaMin = pausas
    .filter(p => p.fin === null)
    .reduce((s, p) => s + (now - new Date(p.inicio)) / MIN, 0);

  // Pausas ANTES de la primera atención (para FRA)
  const pausasAntesPrimera = primera
    ? pausasCerradas.filter(p => new Date(p.fin) <= primera)
    : pausasCerradas;
  const pausasAntesPrimeraMin = pausasAntesPrimera.reduce((s, p) =>
    s + (new Date(p.fin) - new Date(p.inicio)) / MIN, 0);

  // Aging (antigüedad del ticket)
  const agingEnd = cierre || now;
  const agingRawMin = (agingEnd - creacion) / MIN;
  const pausaParaAging = resolucion ? pausasTotalesMin : pausasTotalesMin + pausaAbiertaMin;
  const agingNetoMin = Math.max(0, agingRawMin - pausaParaAging);

  // FRA (tiempo de primera atención)
  const fraRawMin = primera ? (primera - creacion) / MIN : null;
  const fraNetoMin = primera ? Math.max(0, fraRawMin - pausasAntesPrimeraMin) : null;

  // Resolución
  const resolucionRawMin = resolucion ? (resolucion - creacion) / MIN : null;
  const resolucionNetoMin = resolucion
    ? Math.max(0, resolucionRawMin - pausasTotalesMin)
    : null;

  // Cumplimiento (solo sobre resueltos / atendidos)
  const objFRA = ticket.cola_objetivo_primera_atencion_min;
  const objRes = ticket.cola_objetivo_resolucion_min;
  const cumpleFRA = (primera && objFRA !== null && objFRA !== undefined)
    ? fraNetoMin <= objFRA
    : null;
  const cumpleResolucion = (resolucion && objRes !== null && objRes !== undefined)
    ? resolucionNetoMin <= objRes
    : null;

  return {
    abierto: !resolucion,
    aging_neto_min: Math.round(agingNetoMin),
    fra_neto_min: fraNetoMin === null ? null : Math.round(fraNetoMin),
    resolucion_neto_min: resolucionNetoMin === null ? null : Math.round(resolucionNetoMin),
    pausas_totales_min: Math.round(pausasTotalesMin),
    pausa_abierta_min: Math.round(pausaAbiertaMin),
    cumple_fra: cumpleFRA,
    cumple_resolucion: cumpleResolucion,
  };
}

/**
 * Tablero agregado con filtros.
 * Fórmulas documentadas en docs/PROCESOS.md §Indicadores.
 */
async function tablero(filtros = {}) {
  const cond = ['t.activo = true'];
  const params = [];
  if (filtros.cola_id) { params.push(filtros.cola_id); cond.push(`t.cola_id = $${params.length}`); }
  if (filtros.proceso_id) { params.push(filtros.proceso_id); cond.push(`t.proceso_id = $${params.length}`); }
  if (filtros.fecha_desde) { params.push(filtros.fecha_desde); cond.push(`t.fecha_creacion >= $${params.length}`); }
  if (filtros.fecha_hasta) { params.push(filtros.fecha_hasta); cond.push(`t.fecha_creacion <= $${params.length}`); }

  const { rows } = await pool.query(
    `SELECT t.id, t.fecha_creacion, t.fecha_primera_atencion,
            t.fecha_resolucion, t.fecha_cierre, t.reaperturas,
            c.id AS cola_id, c.codigo AS cola_codigo, c.nombre AS cola_nombre,
            c.objetivo_primera_atencion_min AS cola_objetivo_primera_atencion_min,
            c.objetivo_resolucion_min      AS cola_objetivo_resolucion_min,
            p.codigo AS proceso_codigo, p.nombre AS proceso_nombre,
            te.codigo AS estado_codigo, te.es_final,
            tp.codigo AS prioridad_codigo, tp.nombre AS prioridad_nombre,
            (SELECT json_agg(json_build_object('inicio', inicio, 'fin', fin))
              FROM ticket_pausa WHERE ticket_id = t.id) AS pausas
      FROM ticket t
      JOIN cola c ON c.id = t.cola_id
      JOIN proceso p ON p.id = t.proceso_id
      JOIN ticket_estado te ON te.id = t.estado_id
      LEFT JOIN ticket_prioridad tp ON tp.id = t.prioridad_id
      WHERE ${cond.join(' AND ')}`,
    params
  );

  const now = new Date();
  const enriched = rows.map(t => ({
    ...t,
    pausas: t.pausas || [],
    indicadores: calcularIndicadoresTicket(t, t.pausas || [], now),
  }));

  return {
    kpis: agregarKPIs(enriched),
    por_cola: agrupar(enriched, 'cola_codigo', 'cola_nombre'),
    por_proceso: agrupar(enriched, 'proceso_codigo', 'proceso_nombre'),
    por_prioridad: agrupar(enriched, 'prioridad_codigo', 'prioridad_nombre'),
    por_estado: agrupar(enriched, 'estado_codigo', null),
    tickets: enriched.map(t => ({
      id: t.id, cola: t.cola_codigo, proceso: t.proceso_codigo,
      estado: t.estado_codigo, prioridad: t.prioridad_codigo,
      reaperturas: t.reaperturas, ...t.indicadores,
    })),
  };
}

function agregarKPIs(items) {
  const abiertos = items.filter(t => t.indicadores.abierto);
  const resueltos = items.filter(t => !t.indicadores.abierto);

  const fras = resueltos.map(t => t.indicadores.fra_neto_min).filter(x => x !== null);
  const resoluciones = resueltos.map(t => t.indicadores.resolucion_neto_min).filter(x => x !== null);

  const cumpleFRA = resueltos.filter(t => t.indicadores.cumple_fra === true).length;
  const cumpleRes = resueltos.filter(t => t.indicadores.cumple_resolucion === true).length;

  return {
    tickets_total: items.length,
    tickets_abiertos: abiertos.length,
    tickets_resueltos: resueltos.length,
    aging_promedio_abiertos_min: abiertos.length
      ? Math.round(abiertos.reduce((s, t) => s + t.indicadores.aging_neto_min, 0) / abiertos.length)
      : 0,
    fra_promedio_min: fras.length ? Math.round(fras.reduce((a, b) => a + b, 0) / fras.length) : null,
    resolucion_promedio_min: resoluciones.length ? Math.round(resoluciones.reduce((a, b) => a + b, 0) / resoluciones.length) : null,
    cumplimiento_fra_pct: resueltos.length ? Math.round((cumpleFRA / resueltos.length) * 100) : null,
    cumplimiento_resolucion_pct: resueltos.length ? Math.round((cumpleRes / resueltos.length) * 100) : null,
    tickets_pausados: items.filter(t => t.indicadores.pausa_abierta_min > 0).length,
    tickets_reaperturados: items.filter(t => t.reaperturas > 0).length,
  };
}

function agrupar(items, keyCodigo, keyNombre) {
  const map = new Map();
  for (const t of items) {
    const k = t[keyCodigo] || '(sin clasificar)';
    if (!map.has(k)) map.set(k, { codigo: k, nombre: keyNombre ? t[keyNombre] : null, items: [] });
    map.get(k).items.push(t);
  }
  return Array.from(map.values()).map(g => ({
    codigo: g.codigo,
    nombre: g.nombre,
    total: g.items.length,
    abiertos: g.items.filter(t => t.indicadores.abierto).length,
    resueltos: g.items.filter(t => !t.indicadores.abierto).length,
    fra_promedio_min: promedio(g.items.map(t => t.indicadores.fra_neto_min)),
    resolucion_promedio_min: promedio(g.items.map(t => t.indicadores.resolucion_neto_min)),
    cumplimiento_pct: cumplimiento(g.items),
  }));
}

function promedio(arr) {
  const xs = arr.filter(x => x !== null && x !== undefined);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

function cumplimiento(items) {
  const resueltos = items.filter(t => !t.indicadores.abierto && t.indicadores.cumple_resolucion !== null);
  if (resueltos.length === 0) return null;
  const ok = resueltos.filter(t => t.indicadores.cumple_resolucion === true).length;
  return Math.round((ok / resueltos.length) * 100);
}

/** Configuración de niveles de soporte (0–4 ↔ 0–3) */
async function nivelesSoporte() {
  const { rows } = await pool.query(
    `SELECT nivel_04, nombre_04, nivel_03, nombre_03,
            siguiente_escalamiento, descripcion
       FROM nivel_soporte_config ORDER BY nivel_04`
  );
  return rows;
}

module.exports = {
  calcularIndicadoresTicket,
  tablero,
  nivelesSoporte,
};
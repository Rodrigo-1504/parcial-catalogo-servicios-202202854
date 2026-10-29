/**
 * Regla complementaria de clasificación I0–I6 por duración.
 *
 * ⚠️ DECISIÓN DEL PROYECTO ⚠️
 * Los rótulos de la diapositiva 16 se solapan ("3 horas o menos" ⊆ "8 horas o menos")
 * y dejan huecos (no hay intervalo explícito entre "1 semana" y "1 mes").
 * Esta función define intervalos DISJUNTOS que resuelven el solape y los huecos.
 * NO es una regla de la presentación; es una decisión documentada del proyecto.
 *
 * Tabla de mapeo (ver docs/PROCESOS.md §Regla de duraciones):
 *   es_seguridad=true          → I6  (sin importar duración)
 *   duracion = 0 o 'ninguna'   → I0
 *   0 < duracion <= 3h         → I1   (<= 180 min)
 *   3h < duracion <= 8h        → I2   (<= 480 min)
 *   8h < duracion <= 2 días    → I3   (<= 2880 min)
 *   2d < duracion <= 1 semana  → I4   (<= 10080 min)
 *   1 semana < duracion        → I5   (incluye el hueco (1 semana, 1 mes))
 *   duracion = null/undefined  → null (el cliente debe elegir manualmente)
 *
 * Casos de borde: el límite superior pertenece a la categoría (inclusive).
 *   3h → I1;  3h+1min → I2;  8h → I2;  8h+1min → I3;  2d → I3;  2d+1min → I4;
 *   1sem → I4;  1sem+1min → I5.
 */
const MIN = {
  H3: 180,
  H8: 480,
  D2: 2880,
  WEEK: 10080,
};

function clasificarIncidentePorDuracion({ duracionMin, esSeguridad, interrupcion }) {
  if (esSeguridad === true) {
    return { clasificacion_i: 'I6', motivo: 'Seguridad (prevalece sobre duración)' };
  }
  if (interrupcion === 'ninguna') {
    return { clasificacion_i: 'I0', motivo: 'Sin interrupción declarada' };
  }
  if (duracionMin === null || duracionMin === undefined) {
    return { clasificacion_i: null, motivo: 'Duración no especificada; requiere elección manual' };
  }
  if (!Number.isFinite(duracionMin) || duracionMin < 0) {
    throw new Error('duracionMin debe ser numérico >= 0');
  }
  if (duracionMin === 0) return { clasificacion_i: 'I0', motivo: 'Duración 0' };
  if (duracionMin <= MIN.H3)   return { clasificacion_i: 'I1', motivo: `<= ${MIN.H3} min` };
  if (duracionMin <= MIN.H8)   return { clasificacion_i: 'I2', motivo: `<= ${MIN.H8} min` };
  if (duracionMin <= MIN.D2)   return { clasificacion_i: 'I3', motivo: `<= ${MIN.D2} min (2 días)` };
  if (duracionMin <= MIN.WEEK) return { clasificacion_i: 'I4', motivo: `<= ${MIN.WEEK} min (1 semana)` };
  return { clasificacion_i: 'I5', motivo: `> ${MIN.WEEK} min (incluye hueco 1sem–1mes: DECISIÓN DEL PROYECTO)` };
}

/**
 * Cálculo de prioridad visual del slide 16, resuelto por decisión del proyecto.
 * El slide agrupa visualmente pero no define la regla de asignación; esta función
 * NO se usa para clasificar I0–I6, solo para mostrar el campo "prioridad".
 */
function calcularPrioridad({ clasificacion_i, redundancia }) {
  if (!clasificacion_i) return null;
  if (clasificacion_i === 'I6') return 'alta';
  const conRed = redundancia === 'con_redundancia';
  switch (clasificacion_i) {
    case 'I0': return 'baja';
    case 'I1': return conRed ? 'baja' : 'media';
    case 'I2': return conRed ? 'media' : 'alta';
    case 'I3':
    case 'I4':
    case 'I5': return 'alta';
    default: return null;
  }
}

module.exports = { clasificarIncidentePorDuracion, calcularPrioridad, MIN };
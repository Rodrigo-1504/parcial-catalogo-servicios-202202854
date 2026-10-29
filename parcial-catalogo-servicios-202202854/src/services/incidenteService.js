const ticketRepo = require('../repositories/ticketRepository');
const incidenteRepo = require('../repositories/incidenteRepository');
const colaService = require('./colaService');
const { clasificarIncidentePorDuracion, calcularPrioridad } = require('./duracionRules');

class IncidenteError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

class IncidenteService {
  /**
   * Registra/recalcula la clasificación I0–I6 de un ticket de proceso `incidentes`.
   * Acepta duracion_estimada_min, duracion_real_min, interrupcion, redundancia, es_seguridad.
   * La categoría se deriva SIEMPRE por regla complementaria (no se acepta manual).
   */
  async clasificar(user, ticketId, payload) {
    const {
      duracion_estimada_min, duracion_real_min, interrupcion,
      redundancia, es_seguridad,
    } = payload || {};

    if (!['ninguna', 'degradacion', 'interrupcion'].includes(interrupcion)) {
      throw new IncidenteError(400, "interrupcion debe ser 'ninguna'|'degradacion'|'interrupcion'");
    }
    if (redundancia && !['con_redundancia', 'sin_redundancia'].includes(redundancia)) {
      throw new IncidenteError(400, "redundancia inválida");
    }

    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new IncidenteError(404, 'Ticket no encontrado');
    if (ticket.proceso_codigo !== 'incidentes') {
      throw new IncidenteError(400, 'Este ticket no pertenece al proceso incidentes');
    }
    if (user.rol !== 'administrador') {
      await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    }

    // Calcular categoría por regla complementaria
    const { clasificacion_i, motivo } = clasificarIncidentePorDuracion({
      duracionMin: duracion_real_min ?? duracion_estimada_min,
      esSeguridad: es_seguridad === true,
      interrupcion,
    });
    if (!clasificacion_i) {
      throw new IncidenteError(400,
        'No se pudo derivar clasificación I0–I6: falta duración (duracion_real_min o duracion_estimada_min)');
    }

    const prioridad = calcularPrioridad({ clasificacion_i, redundancia });

    const saved = await incidenteRepo.upsert({
      ticketId,
      clasificacion_i,
      es_seguridad: es_seguridad === true,
      interrupcion,
      duracion_estimada_min: duracion_estimada_min ?? null,
      duracion_real_min: duracion_real_min ?? null,
      redundancia: redundancia || null,
      prioridad_calculada: prioridad,
      motivo_clasificacion: motivo,
    });

    // Sincronizar con ticket.detalle.clasificacion_i para el workflow de Fase 6
    await incidenteRepo.syncTicketDetalle(ticketId, { clasificacion_i });

    return saved;
  }

  async obtener(ticketId) {
    return incidenteRepo.findByTicketId(ticketId);
  }
}

const svc = new IncidenteService();
svc.IncidenteError = IncidenteError;
module.exports = svc;
const pool = require('../config/database');
const eventoRepo = require('../repositories/eventoRepository');
const incidenteRepo = require('../repositories/incidenteRepository');
const notifRepo = require('../repositories/notificacionRepository');
const ticketRepo = require('../repositories/ticketRepository');
const colaService = require('./colaService');

class EventoError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

class EventoService {
  /**
   * Procesa/actualiza la clasificación E0-E3 de un ticket de proceso `eventos`.
   * Idempotente por `evento_externo_id`.
   * Para E2/E3 garantiza un incidente vinculado y una notificación persistida.
   */
  async procesar(user, ticketId, payload) {
    const { clasificacion_e, evento_externo_id, interrupcion } = payload || {};
    if (!['E0','E1','E2','E3'].includes(clasificacion_e)) {
      throw new EventoError(400, "clasificacion_e debe ser 'E0'|'E1'|'E2'|'E3'");
    }
    if (!evento_externo_id || !String(evento_externo_id).trim()) {
      throw new EventoError(400, 'evento_externo_id es obligatorio (clave de idempotencia)');
    }

    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new EventoError(404, 'Ticket no encontrado');
    if (ticket.proceso_codigo !== 'eventos') {
      throw new EventoError(400, 'Este ticket no pertenece al proceso eventos');
    }
    if (user.rol !== 'administrador') {
      await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    }

    // Idempotencia: mismo evento_externo_id ya procesado
    const existentePorExt = await eventoRepo.findByEventoExternoId(String(evento_externo_id).trim());
    if (existentePorExt && existentePorExt.ticket_id !== ticketId) {
      throw new EventoError(409,
        `evento_externo_id ya usado por el ticket ${existentePorExt.ticket_id}`);
    }

    // Crear/actualizar evento_detalle
    let evento = existentePorExt;
    if (!evento) {
      evento = await eventoRepo.create({
        ticketId,
        clasificacionE: clasificacion_e,
        eventoExternoId: String(evento_externo_id).trim(),
        interrupcion: interrupcion || null,
      });
    } else {
      // Si ya existe para este ticket, actualizar clasificación si cambió
      if (evento.clasificacion_e !== clasificacion_e) {
        evento = await eventoRepo.update(ticketId, {
          clasificacion_e,
          interrupcion: interrupcion || evento.interrupcion,
        });
      }
    }

    // Sincronizar con ticket.detalle para el workflow de Fase 6
    await eventoRepo.upsertClasificacionDetalle(ticketId, clasificacion_e);

    // E2/E3: crear o vincular incidente + notificación
    if (clasificacion_e === 'E2' || clasificacion_e === 'E3') {
      await this._garantizarIncidenteYNotificacion(user, ticket, evento, clasificacion_e);
    }

    return this.obtener(ticketId);
  }

  async _garantizarIncidenteYNotificacion(user, ticket, evento, clasificacionE) {
    let incidenteId = evento.incidente_vinculado_id;

    // Crear incidente si no hay vínculo previo
    if (!incidenteId) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Releer con FOR UPDATE para evitar carreras
        const { rows: evRows } = await client.query(
          `SELECT * FROM evento_detalle WHERE ticket_id = $1 FOR UPDATE`, [ticket.id]
        );
        const evLocked = evRows[0];
        if (evLocked.incidente_vinculado_id) {
          incidenteId = evLocked.incidente_vinculado_id;
        } else {
          // Crear ticket de incidente
          const estadoNuevo = await client.query(
            `SELECT id FROM ticket_estado WHERE codigo = 'nuevo'`
          );
          const colaIncidente = await client.query(
            `SELECT c.id, c.proceso_id FROM cola c
              JOIN proceso p ON p.id = c.proceso_id
             WHERE p.codigo = 'incidentes' AND c.activo LIMIT 1`
          );
          if (!colaIncidente.rows[0]) {
            throw new EventoError(500, 'No hay cola activa de incidentes configurada');
          }
          const tipoIncidente = await client.query(
            `SELECT id FROM tipo_ticket WHERE codigo = 'incidente' LIMIT 1`
          );
          const canal = await client.query(
            `SELECT id FROM ticket_canal WHERE codigo = 'portal' LIMIT 1`
          );

          const { rows: incRows } = await client.query(
            `INSERT INTO ticket
               (titulo, descripcion, solicitante_id, creador_id,
                servicio_n2_id, servicio_n1_id, tipo_ticket_id,
                proceso_id, cola_id, estado_id, canal_id, motivo_sin_ci)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
             RETURNING id, numero`,
            [
              `Incidente generado por evento ${clasificacionE} (ticket ${ticket.numero})`,
              `Origen: evento ${clasificacionE}. Ticket evento: ${ticket.id}`,
              ticket.solicitante_id,
              user.id,
              ticket.servicio_n2_id,
              ticket.servicio_n1_id,
              tipoIncidente.rows[0].id,
              colaIncidente.rows[0].proceso_id,
              colaIncidente.rows[0].id,
              estadoNuevo.rows[0].id,
              canal.rows[0].id,
              `Creado automáticamente por evento ${clasificacionE}`,
            ]
          );
          incidenteId = incRows[0].id;

          await client.query(
            `UPDATE evento_detalle SET incidente_vinculado_id = $1, updated_at = now()
              WHERE ticket_id = $2`,
            [incidenteId, ticket.id]
          );

          // ticket_relacion evento → incidente (es_incidente_de)
          await client.query(
            `INSERT INTO ticket_relacion (ticket_origen_id, ticket_destino_id, tipo_relacion, descripcion)
             VALUES ($1, $2, 'es_incidente_de', $3)
             ON CONFLICT (ticket_origen_id, ticket_destino_id, tipo_relacion) DO NOTHING`,
            [incidenteId, ticket.id, `Generado por evento ${clasificacionE}`]
          );

          // Bitácora del evento
          await client.query(
            `INSERT INTO ticket_bitacora (ticket_id, actor_id, accion, campo, valor_anterior, valor_nuevo, motivo)
             VALUES ($1, $2, 'incidente_vinculado', 'incidente_vinculado_id', NULL, $3, $4)`,
            [ticket.id, user.id, String(incidenteId), `E2/E3 → incidente ${incRows[0].numero}`]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    // Notificación idempotente
    const clave = `evento:${evento.evento_externo_id}:incidente:${incidenteId}`;
    await notifRepo.createIdempotente({
      ticketId: ticket.id,
      destinoUsuarioId: ticket.solicitante_id,
      tipo: `evento_${clasificacionE}_incidente_vinculado`,
      mensaje: `El evento ${clasificacionE} del ticket ${ticket.numero} generó/vinculó el incidente #${incidenteId}`,
      payload: { incidente_vinculado_id: incidenteId, clasificacion_e: clasificacionE },
      claveIdempotencia: clave,
    });

    return incidenteId;
  }

  async obtener(ticketId) {
    const [evento, incidenteVinculado] = await Promise.all([
      eventoRepo.findByTicketId(ticketId),
      (async () => {
        const ev = await eventoRepo.findByTicketId(ticketId);
        if (!ev || !ev.incidente_vinculado_id) return null;
        return ticketRepo.findById(ev.incidente_vinculado_id);
      })(),
    ]);
    return { evento, incidente_vinculado: incidenteVinculado };
  }
}

const svc = new EventoService();
svc.EventoError = EventoError;
module.exports = svc;
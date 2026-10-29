const pool = require('../config/database');
const repo = require('../repositories/workflowRepository');
const ticketRepo = require('../repositories/ticketRepository');
const colaService = require('./colaService');
const colaRepo = require('../repositories/colaRepository');

class WorkflowError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

class WorkflowService {
  async isAgente(user) {
    if (user.rol === 'administrador') return true;
    const roles = await colaRepo.findUserRolTicketCodes(user.id);
    return roles.includes('agente');
  }

  async isAprobador(user) {
    const roles = await colaRepo.findUserRolTicketCodes(user.id);
    return roles.includes('aprobador');
  }

  // ============================================================
  // Motor de transiciones
  // ============================================================
  async transition(user, ticketId, destinoCodigo, options = {}) {
    const { detalle, motivo, evidencias } = options;

    // 1) Cargar ticket + permisos
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new WorkflowError(404, 'Ticket no encontrado');
    if (!ticket.activo) throw new WorkflowError(400, 'Ticket inactivo');

    // 2) Buscar transición ANTES de tocar el estado (garantía: inválida → sin cambio)
    const tr = await repo.findTransition(ticket.proceso_id, ticket.estado_codigo, destinoCodigo);
    if (!tr) {
      throw new WorkflowError(400,
        `Transición no permitida: ${ticket.estado_codigo} → ${destinoCodigo} en proceso ${ticket.proceso_codigo}`);
    }

    // 3) Permiso según la transición
    if (tr.permiso_requerido === 'aprobar') {
      if (user.rol !== 'administrador') {
        if (!(await this.isAprobador(user))) {
          throw new WorkflowError(403, 'Requiere rol_ticket "aprobador"');
        }
        await colaService.canActOnCola(user, ticket.cola_id, 'aprobar');
      }
    } else {
      // 'atender' u otros
      if (user.rol !== 'administrador') {
        await colaService.canActOnCola(user, ticket.cola_id, 'atender');
      }
    }

    // 4) Validaciones declarativas
    const mergedDetalle = { ...(ticket.detalle || {}), ...(detalle || {}) };
    if (tr.requiere_aprobacion) {
      const approved = await repo.hasApproval(ticketId);
      if (!approved) {
        throw new WorkflowError(400,
          `Transición ${ticket.estado_codigo} → ${destinoCodigo} requiere aprobación registrada`);
      }
    }
    for (const v of tr.validaciones || []) {
      await this._checkValidation(v, mergedDetalle, ticket);
    }

    // 5) Reglas específicas por proceso
    await this._runProcessSpecificRules(ticket, destinoCodigo, mergedDetalle);

    // 6) Aplicar transición
    const estado = await repo.findEstadoByCodigo(destinoCodigo);
    if (!estado) throw new WorkflowError(500, `Estado '${destinoCodigo}' no configurado`);

    const updates = {
      estado_id: estado.id,
      detalle: mergedDetalle,
      fecha_actualizacion: new Date(),
    };
    if (destinoCodigo === 'resuelto') {
      updates.fecha_resolucion = new Date();
      if (mergedDetalle.resolucion) updates.resolucion = String(mergedDetalle.resolucion).trim();
    }
    if (destinoCodigo === 'cerrado') {
      updates.fecha_cierre = new Date();
    }

    await repo.updateTicketState(ticketId, updates);

    // Hook de pausas automáticas al entrar/salir de en_espera
    try {
      if (destinoCodigo === 'en_espera' && ticket.estado_codigo !== 'en_espera') {
        await pool.query(
          `INSERT INTO ticket_pausa (ticket_id, inicio, motivo) VALUES ($1, now(), $2)`,
          [ticketId, 'Entrada a en_espera']
        );
      } else if (ticket.estado_codigo === 'en_espera' && destinoCodigo !== 'en_espera') {
        await pool.query(
          `UPDATE ticket_pausa SET fin = now() WHERE ticket_id = $1 AND fin IS NULL`,
          [ticketId]
        );
      }
    } catch (err) {
      // No bloquear la transición si falla el registro de pausa
      console.error('Error registrando pausa:', err.message);
    }

    await repo.logBitacora({
      ticketId, actorId: user.id, accion: 'transicion',
      campo: 'estado_id', valorAnterior: ticket.estado_codigo, valorNuevo: destinoCodigo,
      motivo: motivo || null,
    });

    return ticketRepo.findById(ticketId);
  }

  // ============================================================
  // Validaciones declarativas (op extensible)
  // ============================================================
  async _checkValidation(v, detalle, ticket) {
    const { campo, op, patron, descripcion } = v;
    const desc = descripcion || campo;

    // Pseudo-campos "__xxx" evaluados contra BD
    if (campo === '__nuevo_servicio_vinculo') {
      if (!(await repo.existsNuevoServicioVinculo(ticket.id))) {
        throw new WorkflowError(400, `Falta: ${desc}`);
      }
      return;
    }
    if (campo === '__incidente_vinculado') {
      if (!(await repo.existsIncidenteVinculado(ticket.id))) {
        throw new WorkflowError(400, `Falta: ${desc}`);
      }
      return;
    }
    if (campo === '__cambio_soluciona') {
      if (!(await repo.existsCambioSoluciona(ticket.id))) {
        throw new WorkflowError(400, `Falta: ${desc}`);
      }
      return;
    }
    if (campo === '__aprobacion_vigente') {
      if (!(await repo.hasApproval(ticket.id))) {
        throw new WorkflowError(400, `Falta: ${desc}`);
      }
      return;
    }

    // Campo regular: extraer de detalle con soporte de ruta "detalle.xxx"
    const path = campo.startsWith('detalle.') ? campo.slice(8) : campo;
    const valor = path.split('.').reduce((o, k) => (o == null ? null : o[k]), detalle);

    switch (op) {
      case 'not_null':
        if (valor === undefined || valor === null) throw new WorkflowError(400, `Falta: ${desc}`);
        break;
      case 'not_empty':
        if (valor == null || (typeof valor === 'string' && !valor.trim())) {
          throw new WorkflowError(400, `Falta: ${desc}`);
        }
        break;
      case 'array_not_empty':
        if (!Array.isArray(valor) || valor.length === 0) throw new WorkflowError(400, `Falta: ${desc}`);
        break;
      case 'matches':
        if (typeof valor !== 'string' || !new RegExp(patron).test(valor)) {
          throw new WorkflowError(400, `Formato inválido en ${desc}`);
        }
        break;
      default:
        throw new WorkflowError(500, `Validación desconocida: ${op}`);
    }
  }

  // ============================================================
  // Reglas duras por proceso (además de las declarativas)
  // ============================================================
  async _runProcessSpecificRules(ticket, destino, detalle) {
    // CAMBIOS: no ejecutar sin aprobación (defensa redundante)
    if (ticket.proceso_codigo === 'cambios' && destino === 'en_progreso'
        && !['aprobado'].includes(ticket.estado_codigo)) {
      const ok = await repo.hasApproval(ticket.id);
      if (!ok) throw new WorkflowError(400, 'Cambio no puede ejecutarse sin aprobación');
    }

    // ACCESOS: sin autoaprobación (el trigger de BD ya lo bloquea al INSERTAR ticket_aprobacion;
    // aquí reforzamos por si la transición a 'aprobado' ocurre sin registro de aprobación).
    if (ticket.proceso_codigo === 'accesos' && destino === 'aprobado') {
      if (!(await repo.hasApproval(ticket.id))) {
        throw new WorkflowError(400, 'Accesos: se requiere aprobación formal registrada antes de aprobar');
      }
    }

    // NUEVOS SERVICIOS: al pasar a 'aprobado', si hay detalle.servicio_n2_id, garantizar vínculo
    if (ticket.proceso_codigo === 'nuevos_servicios' && destino === 'aprobado') {
      if (detalle.servicio_n2_id && !(await repo.existsNuevoServicioVinculo(ticket.id))) {
        await repo.createVinculoServicio({
          ticketId: ticket.id,
          servicioN2Id: detalle.servicio_n2_id,
          accion: 'vinculado',
        });
      }
    }
  }

  // ============================================================
  // Aprobaciones
  // ============================================================
  async aprobar(user, ticketId, { comentario } = {}) {
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new WorkflowError(404, 'Ticket no encontrado');
    if (ticket.estado_codigo !== 'en_aprobacion') {
      throw new WorkflowError(400, `Solo se aprueba desde 'en_aprobacion' (actual: ${ticket.estado_codigo})`);
    }

    // Permisos
    if (user.rol !== 'administrador') {
      if (!(await this.isAprobador(user))) {
        throw new WorkflowError(403, 'Requiere rol_ticket "aprobador"');
      }
      await colaService.canActOnCola(user, ticket.cola_id, 'aprobar');
    }

    // Autoaprobación (refuerzo; trigger BD bloquea también)
    if (user.id === ticket.creador_id || user.id === ticket.solicitante_id) {
      throw new WorkflowError(403, 'Autoaprobación prohibida');
    }

    // Registrar aprobación
    await repo.createApproval({
      ticketId, aprobadorId: user.id, estado: 'aprobado', comentario,
    });

    // Transicionar
    return this.transition(user, ticketId, 'aprobado', {
      motivo: comentario ? `Aprobado: ${comentario}` : 'Aprobado',
    });
  }

  async rechazar(user, ticketId, { comentario }) {
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new WorkflowError(404, 'Ticket no encontrado');
    if (ticket.estado_codigo !== 'en_aprobacion') {
      throw new WorkflowError(400, `Solo se rechaza desde 'en_aprobacion' (actual: ${ticket.estado_codigo})`);
    }
    if (!comentario || !String(comentario).trim()) {
      throw new WorkflowError(400, 'comentario requerido para rechazar');
    }
    if (user.rol !== 'administrador') {
      if (!(await this.isAprobador(user))) {
        throw new WorkflowError(403, 'Requiere rol_ticket "aprobador"');
      }
      await colaService.canActOnCola(user, ticket.cola_id, 'aprobar');
    }

    await repo.createApproval({
      ticketId, aprobadorId: user.id, estado: 'rechazado', comentario,
    });

    return this.transition(user, ticketId, 'rechazado', {
      motivo: String(comentario).trim(),
    });
  }

  // ============================================================
  // Vínculos entre tickets
  // ============================================================
  async vincular(user, ticketId, { tipo_relacion, ticket_destino_id, descripcion }) {
    const VALID = ['relacionado','padre','hijo','duplicado','bloqueado_por','bloquea','causa','soluciona','es_incidente_de'];
    if (!VALID.includes(tipo_relacion)) throw new WorkflowError(400, 'tipo_relacion inválido');
    if (ticketId === ticket_destino_id) throw new WorkflowError(400, 'No se vincula consigo mismo');

    const t = await ticketRepo.findById(ticketId);
    if (!t) throw new WorkflowError(404, 'Ticket origen no encontrado');
    const d = await ticketRepo.findById(ticket_destino_id);
    if (!d) throw new WorkflowError(404, 'Ticket destino no encontrado');

    if (user.rol !== 'administrador') {
      await colaService.canActOnCola(user, t.cola_id, 'atender');
    }

    const rel = await repo.createTicketRelation({
      origen: ticketId, destino: ticket_destino_id, tipoRelacion: tipo_relacion, descripcion,
    });
    await repo.logBitacora({
      ticketId, actorId: user.id, accion: 'vinculado', campo: 'ticket_relacion',
      valorAnterior: null, valorNuevo: `${tipo_relacion}:${ticket_destino_id}`,
    });
    return rel;
  }

  // ============================================================
  // Vínculo de nuevo servicio
  // ============================================================
  async vincularServicio(user, ticketId, { servicio_n2_id, codigo, nombre, n1_id }) {
    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw new WorkflowError(404, 'Ticket no encontrado');
    if (ticket.proceso_codigo !== 'nuevos_servicios') {
      throw new WorkflowError(400, 'Solo para proceso nuevos_servicios');
    }
    if (user.rol !== 'administrador') {
      await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    }

    // Vincular existente
    if (servicio_n2_id) {
      const { rows } = await pool.query(
        `SELECT id FROM servicio_n2 WHERE id = $1 AND estado <> 'inactivo'`,
        [servicio_n2_id]
      );
      if (!rows[0]) throw new WorkflowError(400, 'servicio_n2 no existe o está inactivo');
      return repo.createVinculoServicio({
        ticketId, servicioN2Id: servicio_n2_id, accion: 'vinculado',
      });
    }

    // Crear nuevo (siempre y cuando no exista código — sin duplicar)
    if (!codigo || !nombre || !n1_id) {
      throw new WorkflowError(400, 'codigo, nombre y n1_id requeridos para crear');
    }
    const { rows: dup } = await pool.query(
      `SELECT id FROM servicio_n2 WHERE codigo = $1`, [codigo]
    );
    if (dup[0]) throw new WorkflowError(409, `Código ${codigo} ya existe en catálogo (no se duplica)`);

    const { rows: n1 } = await pool.query(`SELECT id FROM servicio_n1 WHERE id = $1`, [n1_id]);
    if (!n1[0]) throw new WorkflowError(400, 'n1_id no existe');

    const { rows: creado } = await pool.query(
      `INSERT INTO servicio_n2 (codigo, nombre, n1_id, estado) VALUES ($1, $2, $3, 'en_revision')
       RETURNING id`,
      [codigo, nombre, n1_id]
    );
    return repo.createVinculoServicio({
      ticketId, servicioN2Id: creado[0].id, accion: 'creado',
    });
  }
}

const svc = new WorkflowService();
svc.WorkflowError = WorkflowError;
module.exports = svc;
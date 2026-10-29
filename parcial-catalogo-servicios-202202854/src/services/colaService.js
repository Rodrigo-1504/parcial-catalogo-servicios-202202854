const repo = require('../repositories/colaRepository');

class ColaServiceError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const FLAG_MAP = {
  consultar:   'puede_consultar',
  atender:     'puede_atender',
  transferir:  'puede_transferir',
  aprobar:     'puede_aprobar',
  administrar: 'puede_administrar',
};
const ROL_TICKET_REQUIRED = {
  atender:    'agente',
  transferir: 'agente',
  aprobar:    'aprobador',
};

class ColaService {
  // ============================================================
  // Autorización
  // ============================================================
  async canActOnCola(user, colaId, accion) {
    if (!user) throw new ColaServiceError(401, 'No autenticado');
    if (accion === 'consultar') return { allowed: true };
    if (user.rol === 'administrador') return { allowed: true };

    if (user.rol === 'consulta') {
      // Regla dura: consulta NO gana escritura por estar en cola_permiso.
      // Requiere rol_ticket operativo (agente/aprobador) para atender/transferir/aprobar.
      if (accion === 'administrar') {
        throw new ColaServiceError(403, 'Solo el rol administrador puede administrar colas');
      }
      const rolesTicket = await repo.findUserRolTicketCodes(user.id);
      const required = ROL_TICKET_REQUIRED[accion];
      if (required && !rolesTicket.includes(required)) {
        throw new ColaServiceError(403, `Requiere rol operativo '${required}' (rol base consulta no basta)`);
      }
      const requiredRolTicket = ROL_TICKET_REQUIRED[accion] || null;
      const permisos = await repo.findPermisosForUser(user.id, colaId, rolesTicket, requiredRolTicket);
      if (!permisos || !permisos[FLAG_MAP[accion]]) {
        throw new ColaServiceError(403, `Sin permiso '${accion}' en esta cola`);
      }
      return { allowed: true };
    }
    throw new ColaServiceError(403, 'Rol no autorizado');
  }

  // ============================================================
  // CRUD
  // ============================================================
  async listColas(filters) { return repo.findAll(filters); }

  async getCola(id) {
    const cola = await repo.findById(id);
    if (!cola) throw new ColaServiceError(404, 'Cola no encontrada');
    const permisos = await repo.findPermisosByCola(id);
    return { ...cola, permisos };
  }

  async createCola(data) {
    if (!data.codigo || !data.nombre || !data.proceso || !data.ordenamiento) {
      throw new ColaServiceError(400, 'codigo, nombre, proceso y ordenamiento son obligatorios');
    }
    if (await repo.findByCodigo(data.codigo)) {
      throw new ColaServiceError(400, 'Código de cola duplicado');
    }
    const proceso = await repo.findProcesoByCodigo(data.proceso);
    if (!proceso) throw new ColaServiceError(400, `Proceso '${data.proceso}' no existe`);
    const ord = await repo.findOrdenamientoByCodigo(data.ordenamiento);
    if (!ord) throw new ColaServiceError(400, `Ordenamiento '${data.ordenamiento}' no existe`);
    if (data.nivel_soporte !== undefined && (data.nivel_soporte < 0 || data.nivel_soporte > 4)) {
      throw new ColaServiceError(400, 'nivel_soporte debe estar entre 0 y 4');
    }
    return repo.create({
      codigo: data.codigo,
      nombre: data.nombre,
      descripcion: data.descripcion,
      proceso_id: proceso.id,
      nivel_soporte: data.nivel_soporte ?? 1,
      ordenamiento_id: ord.id,
      objetivo_primera_atencion_min: data.objetivo_primera_atencion_min,
      objetivo_resolucion_min: data.objetivo_resolucion_min,
    });
  }

  async updateCola(id, data) {
    const actual = await repo.findById(id);
    if (!actual) throw new ColaServiceError(404, 'Cola no encontrada');
    if (data.codigo && data.codigo !== actual.codigo) {
      if (await repo.findByCodigo(data.codigo)) {
        throw new ColaServiceError(400, 'Código de cola duplicado');
      }
    }
    const fields = { ...data };
    if (data.proceso) {
      const p = await repo.findProcesoByCodigo(data.proceso);
      if (!p) throw new ColaServiceError(400, `Proceso '${data.proceso}' no existe`);
      fields.proceso_id = p.id; delete fields.proceso;
    }
    if (data.ordenamiento) {
      const o = await repo.findOrdenamientoByCodigo(data.ordenamiento);
      if (!o) throw new ColaServiceError(400, `Ordenamiento '${data.ordenamiento}' no existe`);
      fields.ordenamiento_id = o.id; delete fields.ordenamiento;
    }
    return repo.update(id, fields);
  }

  /**
   * Desactiva una cola. Si tiene tickets activos, exige reasignar_a_cola_id.
   * Bloquea la operación si no se puede reasignar con seguridad.
   */
  async deactivateCola(id, { reasignar_a_cola_id, motivo }, actorId) {
    const cola = await repo.findById(id);
    if (!cola) throw new ColaServiceError(404, 'Cola no encontrada');
    if (!cola.activo) throw new ColaServiceError(400, 'Cola ya inactiva');

    const activos = await repo.countActiveTickets(id);
    if (activos === 0) {
      return repo.update(id, { activo: false });
    }

    if (!reasignar_a_cola_id) {
      throw new ColaServiceError(400,
        `La cola tiene ${activos} tickets activos. Proporcione reasignar_a_cola_id`);
    }
    if (reasignar_a_cola_id === id) {
      throw new ColaServiceError(400, 'No puede reasignar la cola a sí misma');
    }
    const dest = await repo.findById(reasignar_a_cola_id);
    if (!dest) throw new ColaServiceError(400, 'Cola destino no existe');
    if (!dest.activo) throw new ColaServiceError(400, 'Cola destino inactiva');
    if (dest.proceso_id !== cola.proceso_id) {
      throw new ColaServiceError(400,
        'La cola destino debe pertenecer al mismo proceso que la cola origen');
    }

    const moved = await repo.reassignAndDeactivate(id, reasignar_a_cola_id,
      actorId, motivo || 'Desactivación de cola');
    return { id, activo: false, tickets_reasignados: moved, reasignados_a: reasignar_a_cola_id };
  }

  // ============================================================
  // PERMISOS
  // ============================================================
  async listPermisos(colaId) {
    const cola = await repo.findById(colaId);
    if (!cola) throw new ColaServiceError(404, 'Cola no encontrada');
    return repo.findPermisosByCola(colaId);
  }

  async createPermiso(colaId, target, flags) {
    const cola = await repo.findById(colaId);
    if (!cola) throw new ColaServiceError(404, 'Cola no encontrada');

    const provided = ['rol', 'usuario_id', 'rol_ticket_id']
      .filter(k => target[k] !== undefined && target[k] !== null);
    if (provided.length !== 1) {
      throw new ColaServiceError(400,
        'Debe especificar exactamente uno de: rol, usuario_id, rol_ticket_id');
    }

    const normalized = {};
    if (target.rol) {
      if (!['administrador','consulta'].includes(target.rol)) {
        throw new ColaServiceError(400, `rol '${target.rol}' inválido`);
      }
      normalized.rol = target.rol;
    } else if (target.usuario_id) {
      const u = await repo.findUsuarioById(target.usuario_id);
      if (!u) throw new ColaServiceError(400, 'usuario_id no existe o está inactivo');
      normalized.usuario_id = target.usuario_id;
    } else if (target.rol_ticket_id) {
      const rt = await repo.findRolTicketByCodigo(target.rol_ticket_id);
      // acepta codigo ('agente') o id numerico
      if (!rt && Number.isInteger(target.rol_ticket_id)) {
        normalized.rol_ticket_id = target.rol_ticket_id;
      } else if (rt) {
        normalized.rol_ticket_id = rt.id;
      } else {
        throw new ColaServiceError(400, `rol_ticket '${target.rol_ticket_id}' no existe`);
      }
    }

    // NUEVO: si ya existe un permiso para el mismo target → UPDATE idempotente
    const existente = await repo.findPermisoByTarget(colaId, normalized);
    if (existente) {
      return repo.updatePermiso(existente.id, flags || {});
    }

    return repo.createPermiso(colaId, normalized, flags || {});
  }

  async updatePermiso(colaId, permisoId, flags) {
    const p = await repo.findPermisoById(permisoId);
    if (!p || p.cola_id !== colaId) throw new ColaServiceError(404, 'Permiso no encontrado');
    return repo.updatePermiso(permisoId, flags);
  }

  async deletePermiso(colaId, permisoId) {
    const p = await repo.findPermisoById(permisoId);
    if (!p || p.cola_id !== colaId) throw new ColaServiceError(404, 'Permiso no encontrado');
    return repo.deletePermiso(permisoId);
  }

  // ============================================================
  // OPERACIONES SOBRE TICKETS
  // ============================================================
  async tomarSiguiente(user, colaId) {
    await this.canActOnCola(user, colaId, 'atender');
    const cola = await repo.findById(colaId);
    if (!cola) throw new ColaServiceError(404, 'Cola no encontrada');
    if (!cola.activo) throw new ColaServiceError(400, 'Cola inactiva');
    const t = await repo.takeNextTicket(colaId, user.id, user.id);
    if (!t) throw new ColaServiceError(404, 'No hay tickets disponibles en esta cola');
    return t;
  }

  async asignarTicket(user, ticketId) {
    const t = await repo.findTicketById(ticketId);
    if (!t) throw new ColaServiceError(404, 'Ticket no encontrado');
    await this.canActOnCola(user, t.cola_id, 'atender');
    if (!t.activo) throw new ColaServiceError(400, 'Ticket inactivo');
    if (t.es_final) throw new ColaServiceError(409, 'Ticket en estado final');
    if (t.responsable_id) throw new ColaServiceError(409, 'Ticket ya asignado a otro usuario');

    const assigned = await repo.assignTicket(ticketId, user.id, user.id);
    if (!assigned) throw new ColaServiceError(409, 'Otro agente tomó el ticket (perdió la carrera)');
    return assigned;
  }

  async transferirTicket(user, ticketId, { cola_destino_id, motivo }) {
    if (!cola_destino_id) throw new ColaServiceError(400, 'cola_destino_id es obligatorio');
    if (!motivo || !motivo.trim()) throw new ColaServiceError(400, 'motivo es obligatorio');

    const ticket = await repo.findTicketById(ticketId);
    if (!ticket) throw new ColaServiceError(404, 'Ticket no encontrado');
    if (!ticket.activo) throw new ColaServiceError(400, 'Ticket inactivo');
    if (ticket.es_final) throw new ColaServiceError(409, 'Ticket en estado final, no transferible');

    // Permiso en ORIGEN (transferir) y en DESTINO (atender)
    await this.canActOnCola(user, ticket.cola_id, 'transferir');

    const dest = await repo.findById(cola_destino_id);
    if (!dest) throw new ColaServiceError(400, 'Cola destino no existe');
    if (!dest.activo) throw new ColaServiceError(400, 'Cola destino inactiva');
    if (dest.id === ticket.cola_id) throw new ColaServiceError(400, 'Ya está en esa cola');
    if (dest.proceso_id !== ticket.proceso_id) {
      throw new ColaServiceError(400,
        `El proceso destino (${dest.proceso_codigo}) no coincide con el ticket (proceso_id=${ticket.proceso_id})`);
    }
    await this.canActOnCola(user, dest.id, 'atender');

    const updated = await repo.transferTicket(ticketId, dest.id, motivo.trim(), user.id);
    if (!updated) throw new ColaServiceError(409, 'No se pudo transferir (conflicto)');
    return updated;
  }
}

const service = new ColaService();
service.ColaServiceError = ColaServiceError;
module.exports = service;
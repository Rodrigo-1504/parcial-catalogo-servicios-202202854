const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const repo = require('../repositories/ticketRepository');
const colaService = require('./colaService');
const colaRepo = require('../repositories/colaRepository');

const STORAGE_ROOT = process.env.STORAGE_PATH || '/app/storage';

// Defensa contra MIME spoofing: sniff de magic bytes
function sniffMagic(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'pdf';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xFF && buf[1] === 0xD8) return 'jpeg';
  if (buf[0] === 0x50 && buf[1] === 0x4B) return 'zip';
  if (buf[0] === 0x4D && buf[1] === 0x5A) return 'exe';
  if (buf[0] === 0xD0 && buf[1] === 0xCF) return 'ole';
  if (buf.every(b => (b >= 0x09 && b <= 0x7E) || b === 0x0A || b === 0x0D)) return 'text';
  return null;
}

const MIME_A_EXT = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpeg'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'application/msword': ['ole'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['zip'],
  'application/vnd.ms-excel': ['ole'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['zip'],
  'text/plain': ['text'],
  'text/csv': ['text'],
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png', 'image/jpeg',
  'text/plain', 'text/csv',
  'application/zip', 'application/x-zip-compressed',
]);

class TicketServiceError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

class TicketService {
  // ============================================================
  // Autorización
  // ============================================================
    async canView(user, ticket) {
    if (user.rol === 'administrador') return true;
    if (ticket.solicitante_id === user.id || ticket.creador_id === user.id) return true;

    // Para ver tickets ajenos se requiere un rol operativo + cola_permiso específico.
    // El rol base 'consulta' NO eleva permisos por pertenecer a una cola (regla dura §3.6).
    const rolesTicket = await colaRepo.findUserRolTicketCodes(user.id);
    if (rolesTicket.length === 0) return false;

    const perm = await colaRepo.findPermisosForUser(user.id, ticket.cola_id, rolesTicket);
    if (!perm || !perm.puede_consultar) return false;
    if (perm.rol === 'consulta') return false;   // ← excluye el grant por rol base

    return true;
  }

  async isAgente(user) {
    if (user.rol === 'administrador') return true;
    const roles = await colaRepo.findUserRolTicketCodes(user.id);
    return roles.includes('agente');
  }

  // ============================================================
  // Crear
  // ============================================================
  async create(user, data) {
    if (!data.titulo || !data.descripcion) {
      throw new TicketServiceError(400, 'titulo y descripcion son obligatorios');
    }
    if (!data.tipo_ticket_id) throw new TicketServiceError(400, 'tipo_ticket_id requerido');
    if (!data.cola_id) throw new TicketServiceError(400, 'cola_id requerido');
    if (!data.servicio_n2_id) throw new TicketServiceError(400, 'servicio_n2_id requerido');

    // Solicitante
    const solicitanteId = data.solicitante_id || user.id;
    if (solicitanteId !== user.id) {
      const esAdmin = user.rol === 'administrador';
      const esAgente = await this.isAgente(user);
      if (!esAdmin && !esAgente) {
        throw new TicketServiceError(403, 'Solo admin o agente pueden crear tickets para otros');
      }
    }
    const solicitante = await repo.findUsuarioById(solicitanteId);
    if (!solicitante) throw new TicketServiceError(400, 'solicitante no existe');
    if (solicitante.estado !== 'activo') throw new TicketServiceError(400, 'solicitante inactivo');

    // Servicio
    const servicio = await repo.findServicioN2ById(data.servicio_n2_id);
    if (!servicio) throw new TicketServiceError(400, 'servicio_n2 no existe');
    if (servicio.estado === 'inactivo') throw new TicketServiceError(400, 'servicio_n2 inactivo');

    // Cola
    const cola = await repo.findColaById(data.cola_id);
    if (!cola) throw new TicketServiceError(400, 'cola no existe');
    if (!cola.activo) throw new TicketServiceError(400, 'cola inactiva');
    const procesoId = cola.proceso_id;

    // Tipo de ticket
    const tipo = await repo.findTipoTicketById(data.tipo_ticket_id);
    if (!tipo) throw new TicketServiceError(400, 'tipo_ticket no existe');
    const compatible = await repo.validateProcesoTipoTicket(procesoId, tipo.id);
    if (!compatible) throw new TicketServiceError(400, 'tipo_ticket no compatible con el proceso de la cola');

    // Canales / prioridades
    const canal = data.canal_id
      ? await repo.findCanalById(data.canal_id)
      : await repo.findCanalByCodigo('portal');
    if (!canal) throw new TicketServiceError(400, 'canal_id no válido');

    if (data.prioridad_id && !(await repo.findPrioridadById(data.prioridad_id))) {
      throw new TicketServiceError(400, 'prioridad_id no existe');
    }
    if (data.impacto_id && !(await repo.findImpactoById(data.impacto_id))) {
      throw new TicketServiceError(400, 'impacto_id no existe');
    }
    if (data.urgencia_id && !(await repo.findUrgenciaById(data.urgencia_id))) {
      throw new TicketServiceError(400, 'urgencia_id no existe');
    }

    // CIs
    const ciIds = Array.isArray(data.ci_ids) ? data.ci_ids : [];
    for (const ciId of ciIds) {
      const ci = await repo.findCIById(ciId);
      if (!ci) throw new TicketServiceError(400, `CI ${ciId} no existe`);
      if (!ci.activo) throw new TicketServiceError(400, `CI ${ciId} inactivo`);
    }
    if (ciIds.length === 0 && (!data.motivo_sin_ci || !String(data.motivo_sin_ci).trim())) {
      throw new TicketServiceError(400, 'motivo_sin_ci requerido cuando no hay CI');
    }
    if (ciIds.length > 0 && data.motivo_sin_ci) {
      throw new TicketServiceError(400, 'no envíe motivo_sin_ci si adjunta CI');
    }

    // Estado inicial
    const estadoNuevo = await repo.findEstadoByCodigo('nuevo');
    if (!estadoNuevo) throw new TicketServiceError(500, 'estado "nuevo" no configurado');

    const fields = {
      titulo: data.titulo.trim(),
      descripcion: data.descripcion.trim(),
      solicitante_id: solicitanteId,
      creador_id: user.id,
      servicio_n2_id: servicio.id,
      servicio_n1_id: servicio.n1_id,
      tipo_ticket_id: tipo.id,
      subtipo: data.subtipo || null,
      proceso_id: procesoId,
      cola_id: cola.id,
      estado_id: estadoNuevo.id,
      prioridad_id: data.prioridad_id || null,
      impacto_id: data.impacto_id || null,
      urgencia_id: data.urgencia_id || null,
      canal_id: canal.id,
      motivo_sin_ci: ciIds.length === 0 ? String(data.motivo_sin_ci).trim() : null,
    };

    const ticket = await repo.create(fields, ciIds);
    return this.getById(user, ticket.id);
  }

  // ============================================================
  // Consulta
  // ============================================================
  async list(user, filters = {}) {
    const limit = Math.min(parseInt(filters.limit, 10) || 20, 100);
    const page = Math.max(parseInt(filters.page, 10) || 1, 1);
    const hasAgente = await this.isAgente(user);
    return repo.findWithFilters({ user, hasAgente, page, limit, filters });
  }

  async getById(user, id) {
    const ticket = await repo.findById(id);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) {
      throw new TicketServiceError(403, 'Sin permiso para ver este ticket');
    }
    const verInternos = await this.isAgente(user);
    const [comentarios, adjuntos, cis, bitacora] = await Promise.all([
      repo.getComments(id, { verInternos }),
      repo.getAttachments(id),
      repo.getCIsForTicket(id),
      verInternos ? repo.getBitacora(id) : Promise.resolve([]),
    ]);
    return { ...ticket, comentarios, adjuntos, cis, bitacora };
  }

  // ============================================================
  // Clasificar
  // ============================================================
  async clasificar(user, ticketId, data) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (user.rol !== 'administrador') {
      await colaService.canActOnCola(user, ticket.cola_id, 'administrar');
    }
    const fields = ['prioridad_id', 'impacto_id', 'urgencia_id', 'tipo_ticket_id', 'cola_id'];
    const updates = {};
    const bitEntries = [];
    for (const f of fields) {
      if (data[f] !== undefined && data[f] !== ticket[f]) {
        updates[f] = data[f];
        bitEntries.push({ accion: 'clasificado', campo: f, valorAnterior: ticket[f], valorNuevo: data[f] });
      }
    }
    if (Object.keys(updates).length === 0) throw new TicketServiceError(400, 'Sin cambios');

    if (updates.cola_id) {
      const newCola = await repo.findColaById(updates.cola_id);
      if (!newCola) throw new TicketServiceError(400, 'nueva cola no existe');
      if (!newCola.activo) throw new TicketServiceError(400, 'nueva cola inactiva');
      const tipo = updates.tipo_ticket_id || ticket.tipo_ticket_id;
      if (!(await repo.validateProcesoTipoTicket(newCola.proceso_id, tipo))) {
        throw new TicketServiceError(400, 'tipo_ticket no compatible con el proceso de la nueva cola');
      }
      updates.proceso_id = newCola.proceso_id;
      bitEntries.push({ accion: 'clasificado', campo: 'proceso_id', valorAnterior: ticket.proceso_id, valorNuevo: newCola.proceso_id });
    }
    updates.fecha_actualizacion = new Date();
    await repo.updateFields(ticketId, updates);
    for (const e of bitEntries) await repo.logBitacora({ ticketId, actorId: user.id, ...e });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Asignar (a sí mismo o a otro usuario)
  // ============================================================
  async asignar(user, ticketId, targetUserId = null) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (ticket.es_final) throw new TicketServiceError(409, 'Ticket en estado final');
    if (ticket.responsable_id) throw new TicketServiceError(409, 'Ticket ya asignado');

    if (targetUserId && targetUserId !== user.id) {
      if (user.rol !== 'administrador') {
        await colaService.canActOnCola(user, ticket.cola_id, 'administrar');
      }
      const u = await repo.findUsuarioById(targetUserId);
      if (!u || u.estado !== 'activo') throw new TicketServiceError(400, 'usuario destino no válido');
    } else {
      await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    }

    const estadoAsignado = await repo.findEstadoByCodigo('asignado');
    const actualizado = await repo.assignTicketAtomic(ticketId, targetUserId || user.id, estadoAsignado.id);
    if (!actualizado) throw new TicketServiceError(409, 'Otro agente tomó el ticket (perdió la carrera)');

    await repo.logBitacora({
      ticketId, actorId: user.id, accion: 'asignado',
      campo: 'responsable_id', valorAnterior: null,
      valorNuevo: targetUserId || user.id,
    });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Atender
  // ============================================================
  async atender(user, ticketId) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    await colaService.canActOnCola(user, ticket.cola_id, 'atender');

    if (!['nuevo', 'asignado', 'reabierto'].includes(ticket.estado_codigo)) {
      throw new TicketServiceError(400, `No se puede atender desde estado ${ticket.estado_codigo}`);
    }
    if (ticket.estado_codigo === 'asignado' && ticket.responsable_id && ticket.responsable_id !== user.id) {
      throw new TicketServiceError(409, 'Ticket asignado a otro usuario');
    }
    const valid = await repo.validateTransition(ticket.proceso_id, ticket.estado_codigo, 'en_analisis');
    if (!valid) throw new TicketServiceError(400, `Sin transición válida: ${ticket.estado_codigo} → en_analisis`);

    const estado = await repo.findEstadoByCodigo('en_analisis');
    const asignando = !ticket.responsable_id;
    await repo.updateFields(ticketId, {
      estado_id: estado.id,
      responsable_id: ticket.responsable_id || user.id,
      fecha_primera_atencion: ticket.fecha_primera_atencion || new Date(),
      fecha_actualizacion: new Date(),
    });
    if (asignando) {
      await repo.logBitacora({ ticketId, actorId: user.id, accion: 'asignado', campo: 'responsable_id', valorAnterior: null, valorNuevo: user.id });
    }
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'atendido', campo: 'estado_id', valorAnterior: ticket.estado_codigo, valorNuevo: 'en_analisis' });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Resolver
  // ============================================================
  async resolver(user, ticketId, { resolucion }) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    if (!resolucion || !String(resolucion).trim()) {
      throw new TicketServiceError(400, 'resolucion requerida');
    }
    if (['resuelto', 'cerrado', 'cancelado'].includes(ticket.estado_codigo)) {
      throw new TicketServiceError(400, `No se puede resolver desde ${ticket.estado_codigo}`);
    }
    const valid = await repo.validateTransition(ticket.proceso_id, ticket.estado_codigo, 'resuelto');
    if (!valid) throw new TicketServiceError(400, `Sin transición válida: ${ticket.estado_codigo} → resuelto`);

    const estado = await repo.findEstadoByCodigo('resuelto');
    await repo.updateFields(ticketId, {
      estado_id: estado.id,
      resolucion: String(resolucion).trim(),
      fecha_resolucion: new Date(),
      fecha_actualizacion: new Date(),
    });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'resuelto', campo: 'estado_id', valorAnterior: ticket.estado_codigo, valorNuevo: 'resuelto' });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'resuelto', campo: 'resolucion', valorAnterior: null, valorNuevo: String(resolucion).trim() });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Cerrar (requiere resuelto + resolución)
  // ============================================================
  async cerrar(user, ticketId) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    await colaService.canActOnCola(user, ticket.cola_id, 'atender');
    if (ticket.estado_codigo !== 'resuelto') {
      throw new TicketServiceError(400, `Solo se puede cerrar en estado 'resuelto' (actual: ${ticket.estado_codigo})`);
    }
    if (!ticket.resolucion || !String(ticket.resolucion).trim()) {
      throw new TicketServiceError(400, 'Cierre sin resolución: no hay resolución registrada');
    }
    const valid = await repo.validateTransition(ticket.proceso_id, 'resuelto', 'cerrado');
    if (!valid) throw new TicketServiceError(400, 'Sin transición válida: resuelto → cerrado');

    const estado = await repo.findEstadoByCodigo('cerrado');
    await repo.updateFields(ticketId, {
      estado_id: estado.id,
      fecha_cierre: new Date(),
      fecha_actualizacion: new Date(),
    });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'cerrado', campo: 'estado_id', valorAnterior: 'resuelto', valorNuevo: 'cerrado' });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Reabrir
  // ============================================================
  async reabrir(user, ticketId, { motivo }) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');

    const canReopen = user.rol === 'administrador'
      || ticket.solicitante_id === user.id
      || ticket.creador_id === user.id;
    if (!canReopen) {
      try { await colaService.canActOnCola(user, ticket.cola_id, 'atender'); }
      catch { throw new TicketServiceError(403, 'Sin permiso para reabrir'); }
    }

    if (ticket.estado_codigo !== 'cerrado') {
      throw new TicketServiceError(400, `Solo se puede reabrir en estado 'cerrado' (actual: ${ticket.estado_codigo})`);
    }
    if (!motivo || !String(motivo).trim()) {
      throw new TicketServiceError(400, 'motivo requerido para reabrir');
    }
    const valid = await repo.validateTransition(ticket.proceso_id, 'cerrado', 'reabierto');
    if (!valid) throw new TicketServiceError(400, 'Sin transición válida: cerrado → reabierto');

    const estado = await repo.findEstadoByCodigo('reabierto');
    await repo.updateFields(ticketId, {
      estado_id: estado.id,
      fecha_resolucion: null,
      fecha_cierre: null,
      resolucion: null,
      reaperturas: (ticket.reaperturas || 0) + 1,
      fecha_actualizacion: new Date(),
    });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'reabierto', campo: 'estado_id', valorAnterior: 'cerrado', valorNuevo: 'reabierto', motivo: String(motivo).trim() });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Escalar (transfer a nivel superior)
  // ============================================================
  async escalar(user, ticketId, { cola_destino_id, motivo }) {
    if (!cola_destino_id) throw new TicketServiceError(400, 'cola_destino_id requerido');
    if (!motivo || !String(motivo).trim()) throw new TicketServiceError(400, 'motivo requerido');

    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (ticket.es_final) throw new TicketServiceError(409, 'Ticket en estado final');

    await colaService.canActOnCola(user, ticket.cola_id, 'transferir');

    const dest = await repo.findColaById(cola_destino_id);
    if (!dest) throw new TicketServiceError(400, 'cola_destino no existe');
    if (!dest.activo) throw new TicketServiceError(400, 'cola_destino inactiva');
    if (dest.proceso_id !== ticket.proceso_id) {
      throw new TicketServiceError(400, 'cola_destino es de otro proceso');
    }

    const src = await repo.findColaById(ticket.cola_id);
    if (dest.nivel_soporte <= src.nivel_soporte) {
      throw new TicketServiceError(400,
        `Escalar requiere nivel superior (actual=${src.nivel_soporte}, destino=${dest.nivel_soporte})`);
    }

    await colaService.canActOnCola(user, dest.id, 'atender');

    const nuevo = await repo.findEstadoByCodigo('nuevo');
    await repo.updateFields(ticketId, {
      cola_id: dest.id,
      responsable_id: null,
      estado_id: nuevo.id,
      fecha_actualizacion: new Date(),
    });

    const motivoTxt = String(motivo).trim();
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'escalado', campo: 'cola_id', valorAnterior: src.id, valorNuevo: dest.id, motivo: motivoTxt });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'escalado', campo: 'responsable_id', valorAnterior: ticket.responsable_id, valorNuevo: null, motivo: motivoTxt });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'escalado', campo: 'estado_id', valorAnterior: ticket.estado_codigo, valorNuevo: 'nuevo', motivo: motivoTxt });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // CI
  // ============================================================
  async linkCI(user, ticketId, { ci_id }) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');
    if (user.rol !== 'administrador' && ticket.solicitante_id !== user.id) {
      try { await colaService.canActOnCola(user, ticket.cola_id, 'atender'); }
      catch { throw new TicketServiceError(403, 'Sin permiso para asociar CI'); }
    }

    const ci = await repo.findCIById(ci_id);
    if (!ci) throw new TicketServiceError(400, 'CI no existe');
    if (!ci.activo) throw new TicketServiceError(400, 'CI inactivo');

    await repo.linkCI(ticketId, ci.id);
    if (ticket.motivo_sin_ci) {
      await repo.updateFields(ticketId, { motivo_sin_ci: null });
    }
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'ci_vinculado', campo: 'ci_id', valorAnterior: null, valorNuevo: ci.id });
    return this.getById(user, ticketId);
  }

  async unlinkCI(user, ticketId, ciId, { motivo } = {}) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');

    const unlinked = await repo.unlinkCI(ticketId, ciId);
    if (!unlinked) throw new TicketServiceError(404, 'Vínculo no encontrado');

    const remaining = await repo.countActiveCIsForTicket(ticketId);
    if (remaining === 0) {
      const motivoTxt = (motivo && String(motivo).trim()) || 'CI desvinculado';
      await repo.updateFields(ticketId, { motivo_sin_ci: motivoTxt });
      await repo.logBitacora({ ticketId, actorId: user.id, accion: 'motivo_sin_ci_actualizado', campo: 'motivo_sin_ci', valorAnterior: null, valorNuevo: motivoTxt });
    }
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'ci_desvinculado', campo: 'ci_id', valorAnterior: ciId, valorNuevo: null });
    return this.getById(user, ticketId);
  }

  // ============================================================
  // Comentarios
  // ============================================================
  async addComment(user, ticketId, { contenido, es_interno }) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');
    if (!contenido || !String(contenido).trim()) throw new TicketServiceError(400, 'contenido requerido');

    if (es_interno && !(await this.isAgente(user))) {
      throw new TicketServiceError(403, 'Solo agentes pueden crear notas internas');
    }
    return repo.createComment(ticketId, user.id, String(contenido).trim(), !!es_interno);
  }

  // ============================================================
  // Adjuntos
  // ============================================================
  async addAttachment(user, ticketId, file) {
    if (!file) throw new TicketServiceError(400, 'archivo requerido');
    if (file.size > MAX_FILE_BYTES) throw new TicketServiceError(400, `archivo excede ${MAX_FILE_BYTES} bytes`);
    if (!ALLOWED_MIME.has(file.mimetype)) throw new TicketServiceError(400, `tipo ${file.mimetype} no permitido`);
    const detected = sniffMagic(file.buffer);
    const allowed = MIME_A_EXT[file.mimetype] || [];
    if (!detected || !allowed.includes(detected)) {
      throw new TicketServiceError(400,
        `Contenido real (${detected || 'desconocido'}) no coincide con tipo declarado (${file.mimetype})`);
    }

    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');

    const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const uuid = crypto.randomUUID();
    const sanitized = String(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const relPath = path.join('adjuntos', String(ticketId), `${uuid}-${sanitized}`);
    const absPath = path.join(STORAGE_ROOT, relPath);

    await fs.promises.mkdir(path.dirname(absPath), { recursive: true });
    await fs.promises.writeFile(absPath, file.buffer);

    const att = await repo.createAttachment({
      ticket_id: ticketId,
      nombre_original: file.originalname,
      mime_type: file.mimetype,
      tamano_bytes: file.size,
      ruta_almacenamiento: relPath,
      checksum_sha256: checksum,
      autor_id: user.id,
    });
    await repo.logBitacora({ ticketId, actorId: user.id, accion: 'adjunto', campo: 'nombre_original', valorAnterior: null, valorNuevo: file.originalname });
    return att;
  }

  async getAttachments(user, ticketId) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');
    return repo.getAttachments(ticketId);
  }

  async downloadAttachment(user, ticketId, attachmentId) {
    const ticket = await repo.findById(ticketId);
    if (!ticket) throw new TicketServiceError(404, 'Ticket no encontrado');
    if (!(await this.canView(user, ticket))) throw new TicketServiceError(403, 'Sin permiso');

    const att = await repo.getAttachmentById(attachmentId);
    if (!att || att.ticket_id !== ticketId) throw new TicketServiceError(404, 'Adjunto no encontrado');

    const absPath = path.resolve(STORAGE_ROOT, att.ruta_almacenamiento);
    if (!absPath.startsWith(path.resolve(STORAGE_ROOT) + path.sep)) {
      throw new TicketServiceError(500, 'Ruta de almacenamiento inválida');
    }
    if (!fs.existsSync(absPath)) throw new TicketServiceError(404, 'Archivo no disponible en disco');
    return { ...att, absolute_path: absPath };
  }
}

const svc = new TicketService();
svc.TicketServiceError = TicketServiceError;
module.exports = svc;
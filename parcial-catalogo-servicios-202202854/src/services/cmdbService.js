const repo = require('../repositories/cmdbRepository');

class CmdbServiceError extends Error {
  constructor(status, message, details) {
    super(message); this.status = status; this.details = details;
  }
}

class CmdbService {
  // ============================================================
  // CLASIFICACIÓN
  // ============================================================
  async listClasificaciones(filters) { return repo.findClasificaciones(filters); }

  async getClasificacion(id) {
    const c = await repo.findClasificacionById(id);
    if (!c) throw new CmdbServiceError(404, 'Clasificación no encontrada');
    const chain = await repo.findClasificacionChain(id);
    return { ...c, cadena: chain };
  }

  async createClasificacion(data) {
    if (!data.codigo || !data.nombre || !data.tipo_ci_id) {
      throw new CmdbServiceError(400, 'codigo, nombre y tipo_ci_id son obligatorios');
    }
    if (await repo.findClasificacionByCodigo(data.codigo)) {
      throw new CmdbServiceError(400, 'Código de clasificación duplicado');
    }
    const tipo = await repo.findTipoCIById(data.tipo_ci_id);
    if (!tipo) throw new CmdbServiceError(400, 'tipo_ci_id no existe');

    let nivel = 1;
    if (data.padre_id) {
      const padre = await repo.findClasificacionById(data.padre_id);
      if (!padre) throw new CmdbServiceError(400, 'Padre no existe');
      if (!padre.activo) throw new CmdbServiceError(400, 'Padre inactivo');
      // Herencia de tipo_ci si no coincide → debe coincidir con el padre
      if (padre.tipo_ci_id !== tipo.id) {
        throw new CmdbServiceError(400, 'tipo_ci_id debe coincidir con el del padre');
      }
      nivel = padre.nivel + 1;
    }
    return repo.createClasificacion({ ...data, nivel });
  }

  async updateClasificacion(id, data) {
    const actual = await repo.findClasificacionById(id);
    if (!actual) throw new CmdbServiceError(404, 'Clasificación no encontrada');

    // Cambio de padre: validar existencia y ciclo
    if (data.padre_id !== undefined && data.padre_id !== null) {
      if (data.padre_id === id) {
        throw new CmdbServiceError(400, 'Un nodo no puede ser su propio padre');
      }
      const padre = await repo.findClasificacionById(data.padre_id);
      if (!padre) throw new CmdbServiceError(400, 'Padre no existe');
      // ¿padre es descendiente del nodo? Si sí → ciclo
      const chain = await repo.findClasificacionChain(data.padre_id);
      if (chain.some(n => n.id === id)) {
        throw new CmdbServiceError(400, 'Ciclo detectado: el padre es descendiente del nodo');
      }
    } else if (data.padre_id === id) {
      throw new CmdbServiceError(400, 'Un nodo no puede ser su propio padre');
    }

    // Desactivar con hijos/CIs activos → rechazar
    if (data.activo === false) {
      const hijos = await repo.countChildrenClasificacion(id);
      const cis = await repo.countCIsEnClasificacion(id);
      if (hijos > 0 || cis > 0) {
        throw new CmdbServiceError(400,
          `No se puede desactivar: tiene ${hijos} hijos y ${cis} CIs activos`);
      }
    }
    return repo.updateClasificacion(id, data);
  }

  async deactivateClasificacion(id) { return this.updateClasificacion(id, { activo: false }); }

  // ============================================================
  // CI
  // ============================================================
  async searchCIs(filters) { return repo.findCIsWithFilters(filters); }

  async getCIDetail(id) {
    const ci = await repo.findCIById(id);
    if (!ci) throw new CmdbServiceError(404, 'CI no encontrado');
    const [clasificacion, atributos, salientes, entrantes, servicios, historial] = await Promise.all([
      repo.findClasificacionChain(ci.clasificacion_id),
      repo.findAtributosByCI(ci.id, ci.clasificacion_id),
      repo.findRelacionesSalientes(ci.id),
      repo.findRelacionesEntrantes(ci.id),
      repo.findServiciosByCI(ci.id),
      repo.findHistorialTicketsByCI(ci.id, 50),
    ]);
    return { ci, clasificacion, atributos, relaciones: { salientes, entrantes }, servicios, historial };
  }

  async createCI(data) {
    if (!data.codigo || !data.nombre || !data.clasificacion_id) {
      throw new CmdbServiceError(400, 'codigo, nombre y clasificacion_id son obligatorios');
    }
    if (await repo.findCIByCodigo(data.codigo)) {
      throw new CmdbServiceError(400, 'Código de CI duplicado');
    }
    const cl = await repo.findClasificacionById(data.clasificacion_id);
    if (!cl) throw new CmdbServiceError(400, 'clasificacion_id no existe');
    if (!cl.activo) throw new CmdbServiceError(400, 'Clasificación inactiva');
    return repo.createCI(data);
  }

  async updateCI(id, data) {
    const actual = await repo.findCIById(id);
    if (!actual) throw new CmdbServiceError(404, 'CI no encontrado');
    if (data.codigo && data.codigo !== actual.codigo) {
      if (await repo.findCIByCodigo(data.codigo)) {
        throw new CmdbServiceError(400, 'Código de CI duplicado');
      }
    }
    if (data.clasificacion_id) {
      const cl = await repo.findClasificacionById(data.clasificacion_id);
      if (!cl) throw new CmdbServiceError(400, 'clasificacion_id no existe');
    }
    return repo.updateCI(id, data);
  }

  async deactivateCI(id) { return this.updateCI(id, { activo: false }); }

  // ============================================================
  // RELACIONES
  // ============================================================
  async listRelacionesDeCI(ciId) {
    const ci = await repo.findCIById(ciId);
    if (!ci) throw new CmdbServiceError(404, 'CI no encontrado');
    const [salientes, entrantes] = await Promise.all([
      repo.findRelacionesSalientes(ciId),
      repo.findRelacionesEntrantes(ciId),
    ]);
    return { salientes, entrantes };
  }

  async createRelacion({ origen_ci_id, destino_ci_id, tipo_relacion, descripcion }) {
    if (!origen_ci_id || !destino_ci_id || !tipo_relacion) {
      throw new CmdbServiceError(400, 'origen_ci_id, destino_ci_id y tipo_relacion son obligatorios');
    }
    if (origen_ci_id === destino_ci_id) {
      throw new CmdbServiceError(400, 'Un CI no puede relacionarse consigo mismo');
    }
    const origen = await repo.findCIById(origen_ci_id);
    const destino = await repo.findCIById(destino_ci_id);
    if (!origen) throw new CmdbServiceError(400, 'origen_ci_id no existe');
    if (!destino) throw new CmdbServiceError(400, 'destino_ci_id no existe');

    const tipo = await repo.findTipoRelacionByCodigo(tipo_relacion);
    if (!tipo) throw new CmdbServiceError(400, `tipo_relacion '${tipo_relacion}' no existe`);

    // Política de ciclos:
    //   tipos direccionales → NO ciclos (rechazar)
    //   tipos simétricos    → ciclos permitidos (topologías de red)
    if (tipo.direccional) {
      const wouldCycle = await repo.pathExistsAcyclic(destino_ci_id, origen_ci_id);
      if (wouldCycle) {
        throw new CmdbServiceError(409,
          `Ciclo detectado: ya existe un camino de ${destino.codigo} a ${origen.codigo} por relaciones dirigidas`);
      }
    }
    return repo.createRelacion({
      origen_ci_id, destino_ci_id,
      tipo_relacion_id: tipo.id,
      descripcion: descripcion || null,
    });
  }

  async deactivateRelacion(id) {
    const rel = await repo.findRelacionById(id);
    if (!rel) throw new CmdbServiceError(404, 'Relación no encontrada');
    return repo.deactivateRelacion(id);
  }

  // ============================================================
  // (c) POTENCIALMENTE AFECTADOS
  // Recorrido BFS con Set de visitados → SIEMPRE termina, incluso con ciclos
  // simétricos en `conectado_a`. Atraviesa todas las relaciones activas
  // porque "afectación" se propaga también por conexiones, no solo dependencias.
  // ============================================================
  async getPotentiallyAffectedServices(ciId) {
    const origen = await repo.findCIById(ciId);
    if (!origen) throw new CmdbServiceError(404, 'CI no encontrado');

    const visited = new Set();          // ← control de visitados
    const queue = [ciId];               // ← BFS
    const reached = [];
    let iterations = 0;
    const MAX_ITER = 100000;            // ← defensa adicional

    while (queue.length > 0) {
      if (++iterations > MAX_ITER) {
        throw new CmdbServiceError(500, 'Límite de iteraciones excedido (posible ciclo)');
      }
      const current = queue.shift();
      if (visited.has(current)) continue;
      visited.add(current);
      reached.push(current);
      const vecinos = await repo.findVecinos(current);
      for (const v of vecinos) {
        if (!visited.has(v)) queue.push(v);
      }
    }

    const servicios = await repo.findServiciosByCIs(reached);
    return {
      ci_origen: { id: origen.id, codigo: origen.codigo, nombre: origen.nombre },
      cis_alcanzados: reached.length,
      iteraciones: iterations,
      servicios_potencialmente_afectados: servicios,
    };
  }

  // ============================================================
  // Atributos por clase
  // ============================================================
  async setAtributoCI(ciId, definicionId, valor) {
    const ci = await repo.findCIById(ciId);
    if (!ci) throw new CmdbServiceError(404, 'CI no encontrado');
    if (!definicionId) throw new CmdbServiceError(400, 'definicionId es obligatorio');
    return repo.upsertAtributoValor(ciId, definicionId, valor);
  }
}

const service = new CmdbService();
service.CmdbServiceError = CmdbServiceError;
module.exports = service;
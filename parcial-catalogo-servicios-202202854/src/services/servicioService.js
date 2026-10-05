const servicioRepository = require('../repositories/servicioRepository');
const organizationRepository = require('../repositories/organizationRepository');
const pool = require('../config/database');

function normalizeState(value, defaultValue = 'activo') {
  if (value === undefined) return defaultValue;
  if (value === true || value === 'true' || value === 'activo') return 'activo';
  if (value === false || value === 'false' || value === 'inactivo') return 'inactivo';
  if (value === 'en_revision') return value;
  throw { status: 400, message: 'Estado inválido' };
}

class ServicioService {
  // ===== VALIDACIONES =====
  async validateN1Exists(n1_id) {
    const n1 = await servicioRepository.findN1ById(n1_id);
    if (!n1) throw { status: 404, message: 'Servicio N1 no existe' };
    return n1;
  }

  async validateN1Active(n1_id) {
    const n1 = await this.validateN1Exists(n1_id);
    if (n1.estado !== 'activo' && n1.activo !== true) {
      throw { status: 400, message: 'Servicio N1 debe estar activo' };
    }
    return n1;
  }

  async validateCatalogos(clase, criticidad, tipo) {
    const find = async (table, value, field, normalizeSpaces = false) => {
      const normalizedValue = normalizeSpaces
        ? String(value).toLowerCase().replace(/[ _]/g, '')
        : String(value).toLowerCase();
      const normalizedColumn = normalizeSpaces
        ? "regexp_replace(lower(nombre), '[ _]', '', 'g')"
        : 'lower(nombre)';
      const { rows } = await pool.query(
        `SELECT id FROM ${table} WHERE id::text = $1 OR ${normalizedColumn} = $2 LIMIT 1`,
        [String(value), normalizedValue]
      );
      if (!rows[0]) throw { status: 400, message: `${field} '${value}' no existe en catálogo` };
      return rows[0].id;
    };

    const [clase_id, criticidad_id, tipo_id] = await Promise.all([
      find('cat_clase', clase, 'Clase', true),
      find('cat_criticidad', criticidad, 'Criticidad'),
      find('cat_tipo', tipo, 'Tipo', true)
    ]);
    return { clase_id, criticidad_id, tipo_id };
  }

  validateMinMax(minimo, maximo) {
    // Ambos presentes: validar minimo ≤ maximo
    if (minimo !== null && minimo !== undefined && maximo !== null && maximo !== undefined) {
      if (!Number.isInteger(minimo) || !Number.isInteger(maximo)) {
        throw { status: 400, message: 'Mínimo y máximo deben ser enteros' };
      }
      if (minimo > maximo) {
        throw { status: 400, message: 'Mínimo no puede ser mayor que máximo' };
      }
    }
  }

  async validateSeccionExists(seccion_id) {
    const { rows } = await pool.query(`SELECT id, estado FROM seccion WHERE id = $1`, [seccion_id]);
    if (!rows[0]) throw { status: 404, message: 'Sección no existe' };
    if (rows[0].estado !== 'activo') throw { status: 400, message: 'Sección debe estar activa' };
    return rows[0];
  }

  async validateUsuarioExists(usuario_id) {
    const { rows } = await pool.query(
      `SELECT u.id, u.estado, p.seccion_id
       FROM usuario u
       LEFT JOIN puesto p ON u.puesto_id = p.id
       WHERE u.id = $1`,
      [usuario_id]
    );
    if (!rows[0]) throw { status: 404, message: 'Usuario no existe' };
    if (rows[0].estado !== 'activo') throw { status: 400, message: 'Usuario debe estar activo' };
    return rows[0];
  }

  async validateUsuarioSeccionMatch(usuario_id, seccion_id) {
    const usuario = await this.validateUsuarioExists(usuario_id);
    if (usuario.seccion_id !== seccion_id) {
      throw {
        status: 400,
        message: 'Usuario no pertenece a la sección especificada'
      };
    }
  }

  // ===== N1 =====
  async getAllN1() {
    return servicioRepository.findAllN1();
  }

  async getN1ById(id) {
    const n1 = await servicioRepository.findN1ById(id);
    if (!n1) throw { status: 404, message: 'Servicio N1 no encontrado' };
    return n1;
  }

  async getN1WithN2s(id) {
    const n1 = await servicioRepository.getN1WithN2s(id);
    if (!n1) throw { status: 404, message: 'Servicio N1 no encontrado' };
    return n1;
  }

  async createN1(codigo, nombre, estado = true) {
    // Validar código único
    const existente = await servicioRepository.findN1ByCodigoExacto(codigo);
    if (existente) {
      throw { status: 400, message: `Código N1 '${codigo}' ya existe` };
    }

    return servicioRepository.createN1(codigo, nombre, normalizeState(estado));
  }

  async updateN1(id, updateData) {
    const n1 = await servicioRepository.findN1ById(id);
    if (!n1) throw { status: 404, message: 'Servicio N1 no encontrado' };

    // Si actualiza código, validar unicidad
    if (updateData.codigo && updateData.codigo !== n1.codigo) {
      const existente = await servicioRepository.findN1ByCodigoExacto(updateData.codigo);
      if (existente) {
        throw { status: 400, message: `Código N1 '${updateData.codigo}' ya existe` };
      }
    }

    return servicioRepository.updateN1(id, {
      ...updateData,
      estado: updateData.estado === undefined ? undefined : normalizeState(updateData.estado)
    });
  }

  // ===== N2 CON FILTROS Y PAGINACIÓN =====
  async getN2WithFilters(filterParams) {
    const { page, limit, n1_id, estado } = filterParams;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw { status: 400, message: 'Paginación inválida (page >= 1, limit entre 1 y 100)' };
    }
    if (n1_id !== undefined && (!Number.isInteger(n1_id) || n1_id < 1)) {
      throw { status: 400, message: 'n1_id inválido' };
    }
    if (estado !== undefined && !['true', 'false', 'ambos', true, false].includes(estado)) {
      throw { status: 400, message: 'estado debe ser true, false o ambos' };
    }
    filterParams.estado = estado === true || estado === 'true'
      ? 'activo'
      : estado === false || estado === 'false' ? 'inactivo' : estado;
    const result = await servicioRepository.findN2WithFilters(filterParams);
    return result;
  }

  async getN2ById(id) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };
    const { codigo_n1, nombre_n1, n1_id, n1_estado, ...fields } = n2;
    return {
      ...fields,
      n1: { id: n1_id, codigo: codigo_n1, nombre: nombre_n1, estado: n1_estado }
    };
  }

  async createN2({
    codigo,
    nombre,
    n1_id,
    clase,
    criticidad,
    tipo,
    descripcion,
    metrica,
    minimo,
    maximo,
    estado = true,
    seccion_id = null,
    usuario_id = null,
    excel_origen = null
  }) {
    // Validaciones
    await this.validateN1Active(n1_id);
    const catalogIds = await this.validateCatalogos(clase, criticidad, tipo);
    this.validateMinMax(minimo, maximo);

    if (seccion_id) {
      await this.validateSeccionExists(seccion_id);
    }

    if (usuario_id) {
      await this.validateUsuarioSeccionMatch(usuario_id, seccion_id);
    }

    // Código único
    const existente = await servicioRepository.findN2ByCodigoExacto(codigo);
    if (existente) {
      throw { status: 400, message: `Código N2 '${codigo}' ya existe` };
    }

    return servicioRepository.createN2({
      codigo,
      nombre,
      n1_id,
      clase,
      criticidad,
      tipo,
      ...catalogIds,
      descripcion,
      metrica,
      minimo,
      maximo,
      estado: normalizeState(estado),
      seccion_responsable_id: seccion_id,
      usuario_responsable_id: usuario_id,
      excel_origen
    });
  }

  async updateN2(id, updateData) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };

    // Re-validar si cambia N1
    if (updateData.n1_id !== undefined) {
      await this.validateN1Active(updateData.n1_id);
    }

    // Re-validar si cambia catálogos
    if (updateData.clase !== undefined || updateData.criticidad !== undefined || updateData.tipo !== undefined) {
      const catalogIds = await this.validateCatalogos(
        updateData.clase ?? n2.clase_id,
        updateData.criticidad ?? n2.criticidad_id,
        updateData.tipo ?? n2.tipo_id
      );
      Object.assign(updateData, catalogIds);
      delete updateData.clase;
      delete updateData.criticidad;
      delete updateData.tipo;
    }

    // Validar min/max
    if (updateData.minimo !== undefined || updateData.maximo !== undefined) {
      const minimo = updateData.minimo !== undefined ? updateData.minimo : n2.minimo;
      const maximo = updateData.maximo !== undefined ? updateData.maximo : n2.maximo;
      this.validateMinMax(minimo, maximo);
    }

    // Si actualiza código, validar unicidad
    const existingCode = n2.codigo_n2 || n2.codigo;
    if (updateData.codigo && updateData.codigo !== existingCode) {
      if (!updateData.justificacion_codigo || !String(updateData.justificacion_codigo).trim()) {
        throw { status: 400, message: 'Cambiar codigo_n2 requiere justificacion_codigo' };
      }
      const existente = await servicioRepository.findN2ByCodigoExacto(updateData.codigo);
      if (existente) {
        throw { status: 400, message: `Código N2 '${updateData.codigo}' ya existe` };
      }
    }

    // Re-validar responsables si cambian
    const effectiveSectionId = updateData.seccion_responsable_id === undefined
      ? n2.seccion_responsable_id
      : updateData.seccion_responsable_id;
    const effectiveUserId = updateData.usuario_responsable_id === undefined
      ? n2.usuario_responsable_id
      : updateData.usuario_responsable_id;
    if (updateData.seccion_responsable_id !== undefined || updateData.usuario_responsable_id !== undefined) {
      if (effectiveSectionId !== null && effectiveSectionId !== undefined) {
        await this.validateSeccionExists(effectiveSectionId);
        if (effectiveUserId !== null && effectiveUserId !== undefined) {
          await this.validateUsuarioSeccionMatch(effectiveUserId, effectiveSectionId);
        }
      } else if (effectiveUserId !== null && effectiveUserId !== undefined) {
        throw { status: 400, message: 'seccion_id requerido para asignar usuario' };
      }
    }

    if (updateData.estado !== undefined) updateData.estado = normalizeState(updateData.estado);
    if (updateData.justificacion_codigo !== undefined) delete updateData.justificacion_codigo;

    return servicioRepository.updateN2(id, updateData);
  }

  async setResponsables(id, seccion_id, usuario_id = null) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };

    await this.validateSeccionExists(seccion_id);

    if (usuario_id) {
      await this.validateUsuarioSeccionMatch(usuario_id, seccion_id);
    }

    return servicioRepository.setResponsables(id, seccion_id, usuario_id);
  }

  async getResponsables(id) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };

    return servicioRepository.getResponsables(id);
  }
}

module.exports = new ServicioService();
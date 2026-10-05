const servicioRepository = require('../repositories/servicioRepository');
const organizationRepository = require('../repositories/organizationRepository');
const pool = require('../config/database');

class ServicioService {
  // ===== VALIDACIONES =====
  async validateN1Exists(n1_id) {
    const n1 = await servicioRepository.findN1ById(n1_id);
    if (!n1) throw { status: 404, message: 'Servicio N1 no existe' };
    return n1;
  }

  async validateN1Active(n1_id) {
    const n1 = await this.validateN1Exists(n1_id);
    if (!n1.estado) throw { status: 400, message: 'Servicio N1 debe estar activo' };
    return n1;
  }

  async validateCatalogos(clase, criticidad, tipo) {
    const query = `
      SELECT
        (SELECT id FROM cat_clase WHERE nombre = $1) as clase_id,
        (SELECT id FROM cat_criticidad WHERE nombre = $2) as criticidad_id,
        (SELECT id FROM cat_tipo WHERE nombre = $3) as tipo_id
    `;
    const { rows } = await pool.query(query, [clase, criticidad, tipo]);
    const { clase_id, criticidad_id, tipo_id } = rows[0];

    if (!clase_id) throw { status: 400, message: `Clase '${clase}' no existe en catálogo` };
    if (!criticidad_id) throw { status: 400, message: `Criticidad '${criticidad}' no existe en catálogo` };
    if (!tipo_id) throw { status: 400, message: `Tipo '${tipo}' no existe en catálogo` };

    return { clase_id, criticidad_id, tipo_id };
  }

  validateMinMax(minimo, maximo) {
    // Ambos presentes: validar minimo ≤ maximo
    if (minimo !== null && minimo !== undefined && maximo !== null && maximo !== undefined) {
      if (minimo > maximo) {
        throw { status: 400, message: 'Mínimo no puede ser mayor que máximo' };
      }
    }
  }

  async validateSeccionExists(seccion_id) {
    const { rows } = await pool.query(`SELECT id, estado FROM seccion WHERE id = $1`, [seccion_id]);
    if (!rows[0]) throw { status: 404, message: 'Sección no existe' };
    if (!rows[0].estado) throw { status: 400, message: 'Sección debe estar activa' };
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
    if (!rows[0].estado) throw { status: 400, message: 'Usuario debe estar activo' };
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

    return servicioRepository.createN1(codigo, nombre, estado);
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

    return servicioRepository.updateN1(id, updateData);
  }

  // ===== N2 CON FILTROS Y PAGINACIÓN =====
  async getN2WithFilters(filterParams) {
    const result = await servicioRepository.findN2WithFilters(filterParams);
    return result;
  }

  async getN2ById(id) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };
    return n2;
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
    await this.validateCatalogos(clase, criticidad, tipo);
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
      descripcion,
      metrica,
      minimo,
      maximo,
      estado,
      seccion_responsable_id: seccion_id,
      usuario_responsable_id: usuario_id,
      excel_origen
    });
  }

  async updateN2(id, updateData) {
    const n2 = await servicioRepository.findN2ById(id);
    if (!n2) throw { status: 404, message: 'Servicio N2 no encontrado' };

    // Re-validar si cambia N1
    if (updateData.n1_id && updateData.n1_id !== n2.n1_id) {
      await this.validateN1Active(updateData.n1_id);
    }

    // Re-validar si cambia catálogos
    if (updateData.clase || updateData.criticidad || updateData.tipo) {
      await this.validateCatalogos(
        updateData.clase || n2.clase,
        updateData.criticidad || n2.criticidad,
        updateData.tipo || n2.tipo
      );
    }

    // Validar min/max
    if (updateData.minimo !== undefined || updateData.maximo !== undefined) {
      const minimo = updateData.minimo !== undefined ? updateData.minimo : n2.minimo;
      const maximo = updateData.maximo !== undefined ? updateData.maximo : n2.maximo;
      this.validateMinMax(minimo, maximo);
    }

    // Si actualiza código, validar unicidad
    if (updateData.codigo && updateData.codigo !== n2.codigo) {
      const existente = await servicioRepository.findN2ByCodigoExacto(updateData.codigo);
      if (existente) {
        throw { status: 400, message: `Código N2 '${updateData.codigo}' ya existe` };
      }
    }

    // Re-validar responsables si cambian
    if (updateData.seccion_responsable_id) {
      await this.validateSeccionExists(updateData.seccion_responsable_id);

      if (updateData.usuario_responsable_id) {
        await this.validateUsuarioSeccionMatch(
          updateData.usuario_responsable_id,
          updateData.seccion_responsable_id
        );
      }
    }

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
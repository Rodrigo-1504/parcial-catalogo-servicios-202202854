const pool = require('../config/database');

class OrganizationRepository {
  // EMPRESA
  async findAllEmpresas(estado = null) {
    let query = 'SELECT id, codigo, nombre, estado, created_at FROM empresa';
    const params = [];
    if (estado !== null) {
      query += ' WHERE estado = $1';
      params.push(estado);
    }
    query += ' ORDER BY codigo';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findEmpresaById(id) {
    const query = 'SELECT id, codigo, nombre, estado, created_at FROM empresa WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createEmpresa(codigo, nombre) {
    const query = 'INSERT INTO empresa (codigo, nombre) VALUES ($1, $2) RETURNING id, codigo, nombre, estado';
    const result = await pool.query(query, [codigo, nombre]);
    return result.rows[0];
  }

  async updateEmpresa(id, codigo, nombre, estado) {
    const query = 'UPDATE empresa SET codigo = $1, nombre = $2, estado = $3 WHERE id = $4 RETURNING *';
    const result = await pool.query(query, [codigo, nombre, estado, id]);
    return result.rows[0] || null;
  }

  async countAreasActiveInEmpresa(empresaId) {
    const query = 'SELECT COUNT(*) as count FROM area WHERE empresa_id = $1 AND estado = \'activo\'';
    const result = await pool.query(query, [empresaId]);
    return parseInt(result.rows[0].count, 10);
  }

  // ÁREA
  async findAllAreas(empresaId, estado = null) {
    let query = 'SELECT id, empresa_id, codigo, nombre, estado, created_at FROM area WHERE empresa_id = $1';
    const params = [empresaId];
    if (estado !== null) {
      query += ' AND estado = $2';
      params.push(estado);
    }
    query += ' ORDER BY codigo';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findAreaById(id) {
    const query = 'SELECT id, empresa_id, codigo, nombre, estado, created_at FROM area WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createArea(empresaId, codigo, nombre) {
    const query = 'INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING *';
    const result = await pool.query(query, [empresaId, codigo, nombre]);
    return result.rows[0];
  }

  async updateArea(id, codigo, nombre, estado) {
    const query = 'UPDATE area SET codigo = $1, nombre = $2, estado = $3 WHERE id = $4 RETURNING *';
    const result = await pool.query(query, [codigo, nombre, estado, id]);
    return result.rows[0] || null;
  }

  async countDepartmentosActiveInArea(areaId) {
    const query = 'SELECT COUNT(*) as count FROM departamento WHERE area_id = $1 AND estado = \'activo\'';
    const result = await pool.query(query, [areaId]);
    return parseInt(result.rows[0].count, 10);
  }

  // DEPARTAMENTO
  async findAllDepartamentos(areaId, estado = null) {
    let query = 'SELECT id, area_id, codigo, nombre, estado, created_at FROM departamento WHERE area_id = $1';
    const params = [areaId];
    if (estado !== null) {
      query += ' AND estado = $2';
      params.push(estado);
    }
    query += ' ORDER BY codigo';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findDepartamentoById(id) {
    const query = 'SELECT id, area_id, codigo, nombre, estado, created_at FROM departamento WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createDepartamento(areaId, codigo, nombre) {
    const query = 'INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING *';
    const result = await pool.query(query, [areaId, codigo, nombre]);
    return result.rows[0];
  }

  async updateDepartamento(id, codigo, nombre, estado) {
    const query = 'UPDATE departamento SET codigo = $1, nombre = $2, estado = $3 WHERE id = $4 RETURNING *';
    const result = await pool.query(query, [codigo, nombre, estado, id]);
    return result.rows[0] || null;
  }

  async countSeccionesActiveInDepartamento(deptId) {
    const query = 'SELECT COUNT(*) as count FROM seccion WHERE departamento_id = $1 AND estado = \'activo\'';
    const result = await pool.query(query, [deptId]);
    return parseInt(result.rows[0].count, 10);
  }

  // SECCIÓN
  async findAllSecciones(departamentoId, estado = null) {
    let query = 'SELECT id, departamento_id, codigo, nombre, estado, created_at FROM seccion WHERE departamento_id = $1';
    const params = [departamentoId];
    if (estado !== null) {
      query += ' AND estado = $2';
      params.push(estado);
    }
    query += ' ORDER BY codigo';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findSeccionById(id) {
    const query = 'SELECT id, departamento_id, codigo, nombre, estado, created_at FROM seccion WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createSeccion(departamentoId, codigo, nombre) {
    const query = 'INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING *';
    const result = await pool.query(query, [departamentoId, codigo, nombre]);
    return result.rows[0];
  }

  async updateSeccion(id, codigo, nombre, estado) {
    const query = 'UPDATE seccion SET codigo = $1, nombre = $2, estado = $3 WHERE id = $4 RETURNING *';
    const result = await pool.query(query, [codigo, nombre, estado, id]);
    return result.rows[0] || null;
  }

  async countPuestosActiveInSeccion(seccId) {
    const query = 'SELECT COUNT(*) as count FROM puesto WHERE seccion_id = $1 AND estado = \'activo\'';
    const result = await pool.query(query, [seccId]);
    return parseInt(result.rows[0].count, 10);
  }

  // PUESTO
  async findAllPuestos(seccionId, estado = null) {
    let query = 'SELECT id, seccion_id, codigo, nombre, estado, created_at FROM puesto WHERE seccion_id = $1';
    const params = [seccionId];
    if (estado !== null) {
      query += ' AND estado = $2';
      params.push(estado);
    }
    query += ' ORDER BY codigo';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findPuestoById(id) {
    const query = 'SELECT id, seccion_id, codigo, nombre, estado, created_at FROM puesto WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createPuesto(seccionId, codigo, nombre) {
    const query = 'INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING *';
    const result = await pool.query(query, [seccionId, codigo, nombre]);
    return result.rows[0];
  }

  async updatePuesto(id, codigo, nombre, estado) {
    const query = 'UPDATE puesto SET codigo = $1, nombre = $2, estado = $3 WHERE id = $4 RETURNING *';
    const result = await pool.query(query, [codigo, nombre, estado, id]);
    return result.rows[0] || null;
  }

  async countUsuariosActiveInPuesto(puestoId) {
    const query = 'SELECT COUNT(*) as count FROM usuario WHERE puesto_id = $1 AND estado = \'activo\'';
    const result = await pool.query(query, [puestoId]);
    return parseInt(result.rows[0].count, 10);
  }

  // Helpers para árbol ancestro
  async getEmpresaByAreaId(areaId) {
    const query = 'SELECT e.id, e.codigo, e.nombre FROM empresa e JOIN area a ON a.empresa_id = e.id WHERE a.id = $1';
    const result = await pool.query(query, [areaId]);
    return result.rows[0] || null;
  }

  async getAncestors(entidad, id) {
    // Retorna ancestors hasta empresa
    const queries = {
      area: `SELECT 'empresa' as type, e.id, e.codigo, e.nombre FROM empresa e 
             JOIN area a ON a.empresa_id = e.id WHERE a.id = $1`,
      departamento: `SELECT 'area' as type, a.id, a.codigo, a.nombre FROM area a 
                     JOIN departamento d ON d.area_id = a.id WHERE d.id = $1`,
      seccion: `SELECT 'departamento' as type, d.id, d.codigo, d.nombre FROM departamento d 
                JOIN seccion s ON s.departamento_id = d.id WHERE s.id = $1`,
      puesto: `SELECT 'seccion' as type, s.id, s.codigo, s.nombre FROM seccion s 
               JOIN puesto p ON p.seccion_id = s.id WHERE p.id = $1`,
      usuario: `SELECT 'puesto' as type, p.id, p.codigo, p.nombre FROM puesto p 
                JOIN usuario u ON u.puesto_id = p.id WHERE u.id = $1`
    };
    
    const result = await pool.query(queries[entidad], [id]);
    return result.rows;
  }
}

module.exports = new OrganizationRepository();

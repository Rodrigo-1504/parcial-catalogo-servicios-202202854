const pool = require('../config/database');

class ImportRepository {
  async findN1ByCode(codigo) {
    const query = 'SELECT id FROM servicio_n1 WHERE codigo = $1 LIMIT 1';
    const result = await pool.query(query, [codigo]);
    return result.rows[0] || null;
  }

  async findN2ByCode(codigo) {
    const query = 'SELECT id, n1_id FROM servicio_n2 WHERE codigo = $1 LIMIT 1';
    const result = await pool.query(query, [codigo]);
    return result.rows[0] || null;
  }

  async findN2ByCodigoAndN1(codigo, n1Id) {
    const query = 'SELECT id FROM servicio_n2 WHERE codigo = $1 AND n1_id = $2';
    const result = await pool.query(query, [codigo, n1Id]);
    return result.rows[0] || null;
  }

  async createN1(codigo, nombre) {
    const query = 'INSERT INTO servicio_n1 (codigo, nombre, estado) VALUES ($1, $2, \'activo\') RETURNING id';
    const result = await pool.query(query, [codigo, nombre]);
    return result.rows[0].id;
  }

  async updateN1(id, nombre) {
    const query = 'UPDATE servicio_n1 SET nombre = $1 WHERE id = $2';
    await pool.query(query, [nombre, id]);
  }

  async createN2(n1Id, codigo, nombre, claseId, criticidadId, tipoId, descripcion, metrica, minimo, maximo, seccId, estado) {
    const query = `INSERT INTO servicio_n2 
                   (n1_id, codigo, nombre, clase_id, criticidad_id, tipo_id, descripcion, metrica, minimo, maximo, seccion_responsable_id, estado, excel_origen)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'hoja=Servicios Externos')
                   RETURNING id`;
    const result = await pool.query(query, [n1Id, codigo, nombre, claseId, criticidadId, tipoId, descripcion, metrica, minimo, maximo, seccId, estado]);
    return result.rows[0].id;
  }

  async updateN2(id, nombre, claseId, criticidadId, tipoId, descripcion, metrica, minimo, maximo, estado) {
    const query = `UPDATE servicio_n2 SET 
                   nombre = $1, clase_id = $2, criticidad_id = $3, tipo_id = $4, descripcion = $5, 
                   metrica = $6, minimo = $7, maximo = $8, estado = $9
                   WHERE id = $10`;
    await pool.query(query, [nombre, claseId, criticidadId, tipoId, descripcion, metrica, minimo, maximo, estado, id]);
  }

  async logImport(hoja, filaRango, n1Id, n2Id, accion, transformaciones, observacion) {
    const query = `INSERT INTO import_log (hoja, fila_rango, n1_id, n2_id, accion, transformaciones, observacion)
                   VALUES ($1, $2, $3, $4, $5, $6, $7)`;
    await pool.query(query, [hoja, filaRango, n1Id, n2Id, accion, transformaciones, observacion]);
  }

  async logEvidence(importLogId, tipo, descripcion, resolucion) {
    const query = `INSERT INTO evidencia_conflicto (import_log_id, tipo_conflicto, descripcion, resolucion)
                   VALUES ($1, $2, $3, $4)`;
    await pool.query(query, [importLogId, tipo, descripcion, resolucion]);
  }

  async getCatalogValue(tabla, valor) {
    const query = `SELECT id FROM ${tabla} WHERE nombre = $1 LIMIT 1`;
    try {
      const result = await pool.query(query, [valor]);
      return result.rows[0]?.id || null;
    } catch {
      return null;
    }
  }
}

module.exports = new ImportRepository();

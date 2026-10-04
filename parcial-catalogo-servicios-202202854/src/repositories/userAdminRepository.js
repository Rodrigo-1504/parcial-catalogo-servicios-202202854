const pool = require('../config/database');

class UserAdminRepository {
  async findAllUsuarios(estado = null) {
    let query = `SELECT id, nombre, login, email, rol, estado, puesto_id, created_at 
                FROM usuario`;
    const params = [];
    if (estado !== null) {
      query += ' WHERE estado = $1';
      params.push(estado);
    }
    query += ' ORDER BY login';
    const result = await pool.query(query, params);
    return result.rows;
  }

  async findUsuarioById(id) {
    const query = `SELECT id, nombre, login, email, rol, estado, puesto_id, created_at 
                   FROM usuario WHERE id = $1`;
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async createUsuario(nombre, login, email, passwordHash, rol, puestoId) {
    const query = `INSERT INTO usuario (nombre, login, email, password_hash, rol, puesto_id, estado)
                   VALUES ($1, $2, $3, $4, $5, $6, 'activo')
                   RETURNING id, nombre, login, email, rol, puesto_id, estado`;
    const result = await pool.query(query, [nombre, login, email, passwordHash, rol, puestoId]);
    return result.rows[0];
  }

  async updateUsuario(id, nombre, rol, estado) {
    const query = `UPDATE usuario SET nombre = $1, rol = $2, estado = $3 WHERE id = $4 
                   RETURNING id, nombre, login, email, rol, estado, puesto_id`;
    const result = await pool.query(query, [nombre, rol, estado, id]);
    return result.rows[0] || null;
  }

  async getPuestoWithAncestors(puestoId) {
    const query = `SELECT p.id as puesto_id, p.codigo as puesto_codigo, p.nombre as puesto_nombre,
                          s.id as seccion_id, s.codigo as seccion_codigo,
                          d.id as departamento_id, d.codigo as departamento_codigo,
                          a.id as area_id, a.codigo as area_codigo,
                          e.id as empresa_id, e.codigo as empresa_codigo, e.nombre as empresa_nombre
                   FROM puesto p
                   JOIN seccion s ON p.seccion_id = s.id
                   JOIN departamento d ON s.departamento_id = d.id
                   JOIN area a ON d.area_id = a.id
                   JOIN empresa e ON a.empresa_id = e.id
                   WHERE p.id = $1`;
    const result = await pool.query(query, [puestoId]);
    return result.rows[0] || null;
  }
}

module.exports = new UserAdminRepository();

const pool = require('../config/database');

class UserRepository {
  async findByLoginOrEmail(loginOrEmail) {
    const query = `
      SELECT id, nombre, login, email, password_hash, rol, estado, puesto_id
      FROM usuario
      WHERE (login = $1 OR email = $1)
      LIMIT 1
    `;
    const result = await pool.query(query, [loginOrEmail]);
    return result.rows[0] || null;
  }

  async findById(id) {
    const query = `
      SELECT id, nombre, login, email, rol, estado, puesto_id
      FROM usuario
      WHERE id = $1
    `;
    const result = await pool.query(query, [id]);
    return result.rows[0] || null;
  }

  async create(nombre, login, email, passwordHash, rol = 'consulta') {
    const query = `
      INSERT INTO usuario (nombre, login, email, password_hash, rol, estado)
      VALUES ($1, $2, $3, $4, $5, 'activo')
      RETURNING id, nombre, login, email, rol, estado
    `;
    const result = await pool.query(query, [nombre, login, email, passwordHash, rol]);
    return result.rows[0];
  }
}

module.exports = new UserRepository();

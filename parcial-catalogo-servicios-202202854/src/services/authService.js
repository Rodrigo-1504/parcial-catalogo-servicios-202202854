const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const pool = require('../config/database');
const crypto = require('crypto');
const BCRYPT_ROUNDS = 10;
const JWT_SECRET = process.env.JWT_SECRET || 'cambiar_en_produccion_key_secreta_larga';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

class AuthService {
  async hashPassword(password) {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  async comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  generateToken(userId, login, rol) {
    return jwt.sign(
      {
        id: userId,
        login,
        rol,
        jti: crypto.randomUUID(),   // único por login → evita colisión UNIQUE(sesion.token)
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
  }

  verifyToken(token) {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return null;
    }
  }

  async login(loginOrEmail, password) {
    const user = await userRepository.findByLoginOrEmail(loginOrEmail);
    
    if (!user) {
      return { error: 'Credenciales inválidas', status: 401 };
    }

    if (user.estado !== 'activo') {
      return { error: 'Credenciales inválidas', status: 401 };
    }

    const isValid = await this.comparePassword(password, user.password_hash);
    if (!isValid) {
      return { error: 'Credenciales inválidas', status: 401 };
    }

    const token = this.generateToken(user.id, user.login, user.rol);
    const claims = jwt.decode(token);
    await pool.query(
      'INSERT INTO sesion (usuario_id, token, expira, revocada) VALUES ($1, $2, to_timestamp($3), false)',
      [user.id, token, claims.exp]
    );
    return { token, expiresIn: JWT_EXPIRES_IN };
  }

  async isSessionValid(token, userId) {
    const result = await pool.query(`SELECT 1
      FROM sesion s JOIN usuario u ON u.id = s.usuario_id
      WHERE s.token = $1 AND s.usuario_id = $2 AND s.revocada = false
        AND s.expira > now() AND u.estado = 'activo'`, [token, userId]);
    return result.rowCount > 0;
  }

  async logout(token) {
    const result = await pool.query(`UPDATE sesion SET revocada = true
      WHERE token = $1 AND revocada = false RETURNING id`, [token]);
    return result.rowCount > 0;
  }

  async register(nombre, login, email, password, rol = 'consulta') {
    const existing = await userRepository.findByLoginOrEmail(login);
    if (existing) {
      return { error: 'Usuario o correo ya existe', status: 400 };
    }

    const hash = await this.hashPassword(password);
    const user = await userRepository.create(nombre, login, email, hash, rol);
    return { user };
  }
}

module.exports = new AuthService();

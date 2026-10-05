const pool = require('../config/database');

class ServicioRepository {
  // ===== SERVICIOS N1 =====
  async findAllN1() {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado
       FROM servicio_n1
       ORDER BY codigo ASC`
    );
    return rows;
  }

  async findN1ById(id) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado
       FROM servicio_n1
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findN1ByCodigoExacto(codigo) {
    const { rows } = await pool.query(
      `SELECT id, codigo, nombre, estado
       FROM servicio_n1
       WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
  }

  async createN1(codigo, nombre, estado = true) {
    const { rows } = await pool.query(
      `INSERT INTO servicio_n1 (codigo, nombre, estado)
       VALUES ($1, $2, $3)
       RETURNING id, codigo, nombre, estado`,
      [codigo, nombre, estado]
    );
    return rows[0];
  }

  async updateN1(id, { codigo, nombre, estado }) {
    const { rows } = await pool.query(
      `UPDATE servicio_n1
       SET codigo = COALESCE($1, codigo),
           nombre = COALESCE($2, nombre),
           estado = COALESCE($3, estado),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, codigo, nombre, estado`,
      [codigo, nombre, estado, id]
    );
    return rows[0] || null;
  }

  async getN1WithN2s(id) {
    // N1 + lista de N2 asociados
    const n1Query = `
      SELECT id, codigo, nombre, estado
      FROM servicio_n1
      WHERE id = $1
    `;
    const n2Query = `
      SELECT id, codigo, nombre, clase, criticidad, tipo, estado
      FROM servicio_n2
      WHERE n1_id = $1
      ORDER BY codigo ASC
    `;

    const [n1Res, n2Res] = await Promise.all([
      pool.query(n1Query, [id]),
      pool.query(n2Query, [id])
    ]);

    if (!n1Res.rows[0]) return null;

    return {
      ...n1Res.rows[0],
      servicios_n2: n2Res.rows
    };
  }

  // ===== SERVICIOS N2 CON FILTROS, BÚSQUEDA Y PAGINACIÓN =====
  async findN2WithFilters({
    page = 1,
    limit = 20,
    n1_id,
    estado,
    clase,
    criticidad,
    tipo,
    search
  }) {
    const offset = (page - 1) * limit;
    let query = `
      SELECT
        sn2.id,
        sn2.codigo as codigo_n2,
        sn2.nombre as nombre_n2,
        sn2.clase,
        sn2.criticidad,
        sn2.tipo,
        sn2.metrica,
        sn2.minimo,
        sn2.maximo,
        sn2.estado,
        sn2.descripcion,
        sn1.id as n1_id,
        sn1.codigo as codigo_n1,
        sn1.nombre as nombre_n1,
        sec.id as seccion_id,
        sec.nombre as seccion_nombre,
        usr.id as usuario_id,
        usr.login as usuario_login,
        usr.email as usuario_email
      FROM servicio_n2 sn2
      JOIN servicio_n1 sn1 ON sn2.n1_id = sn1.id
      LEFT JOIN seccion sec ON sn2.seccion_responsable_id = sec.id
      LEFT JOIN usuario usr ON sn2.usuario_responsable_id = usr.id
      WHERE 1=1
    `;

    const params = [];
    let paramIdx = 1;

    // Filtros
    if (n1_id) {
      query += ` AND sn2.n1_id = $${paramIdx}`;
      params.push(n1_id);
      paramIdx++;
    }

    if (estado !== undefined && estado !== null) {
      if (estado !== 'ambos') {
        const estadoBool = estado === 'true' || estado === true;
        query += ` AND sn2.estado = $${paramIdx}`;
        params.push(estadoBool);
        paramIdx++;
      }
    }

    // Clase: puede ser array o string "RECURRENTE,A_DEMANDA"
    if (clase) {
      const clases = Array.isArray(clase) ? clase : clase.split(',');
      const placeholders = clases.map(() => `$${paramIdx++}`).join(',');
      query += ` AND sn2.clase IN (${placeholders})`;
      params.push(...clases);
    }

    // Criticidad
    if (criticidad) {
      const criticidades = Array.isArray(criticidad) ? criticidad : criticidad.split(',');
      const placeholders = criticidades.map(() => `$${paramIdx++}`).join(',');
      query += ` AND sn2.criticidad IN (${placeholders})`;
      params.push(...criticidades);
    }

    // Tipo
    if (tipo) {
      const tipos = Array.isArray(tipo) ? tipo : tipo.split(',');
      const placeholders = tipos.map(() => `$${paramIdx++}`).join(',');
      query += ` AND sn2.tipo IN (${placeholders})`;
      params.push(...tipos);
    }

    // Búsqueda: código o nombre (case-insensitive)
    if (search) {
      query += ` AND (sn2.codigo ILIKE $${paramIdx} OR sn2.nombre ILIKE $${paramIdx})`;
      params.push(`%${search}%`);
      paramIdx++;
    }

    // Total antes de paginación
    const countQuery = query.replace(
      /SELECT[\s\S]*?FROM/,
      'SELECT COUNT(*) as total FROM'
    ).replace(/ORDER BY[\s\S]*$/i, '');

    const countRes = await pool.query(countQuery, params);
    const total = parseInt(countRes.rows[0].total, 10);

    // Paginación + orden
    query += ` ORDER BY sn1.codigo ASC, sn2.codigo ASC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
    params.push(limit, offset);

    const { rows } = await pool.query(query, params);

    return {
      servicios: rows,
      total,
      pagina: page,
      limite: limit,
      total_paginas: Math.ceil(total / limit)
    };
  }

  async findN2ById(id) {
    const { rows } = await pool.query(
      `SELECT
        sn2.id,
        sn2.codigo,
        sn2.nombre,
        sn2.n1_id,
        sn2.clase,
        sn2.criticidad,
        sn2.tipo,
        sn2.metrica,
        sn2.minimo,
        sn2.maximo,
        sn2.estado,
        sn2.descripcion,
        sn2.seccion_responsable_id,
        sn2.usuario_responsable_id,
        sn2.excel_origen,
        sn1.codigo as n1_codigo,
        sn1.nombre as n1_nombre,
        sec.nombre as seccion_nombre,
        usr.login as usuario_login
       FROM servicio_n2 sn2
       JOIN servicio_n1 sn1 ON sn2.n1_id = sn1.id
       LEFT JOIN seccion sec ON sn2.seccion_responsable_id = sec.id
       LEFT JOIN usuario usr ON sn2.usuario_responsable_id = usr.id
       WHERE sn2.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  async findN2ByCodigoExacto(codigo) {
    const { rows } = await pool.query(
      `SELECT id FROM servicio_n2 WHERE codigo = $1`,
      [codigo]
    );
    return rows[0] || null;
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
    seccion_responsable_id = null,
    usuario_responsable_id = null,
    excel_origen = null
  }) {
    const { rows } = await pool.query(
      `INSERT INTO servicio_n2 (
        codigo, nombre, n1_id, clase, criticidad, tipo,
        descripcion, metrica, minimo, maximo, estado,
        seccion_responsable_id, usuario_responsable_id, excel_origen
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id, codigo, nombre, estado`,
      [
        codigo, nombre, n1_id, clase, criticidad, tipo,
        descripcion, metrica, minimo, maximo, estado,
        seccion_responsable_id, usuario_responsable_id, excel_origen
      ]
    );
    return rows[0];
  }

  async updateN2(id, updateData) {
    const fields = [];
    const params = [];
    let paramIdx = 1;

    const allowed = [
      'codigo', 'nombre', 'clase', 'criticidad', 'tipo',
      'descripcion', 'metrica', 'minimo', 'maximo', 'estado',
      'seccion_responsable_id', 'usuario_responsable_id'
    ];

    for (const field of allowed) {
      if (field in updateData && updateData[field] !== undefined) {
        fields.push(`${field} = $${paramIdx}`);
        params.push(updateData[field]);
        paramIdx++;
      }
    }

    if (fields.length === 0) return null;

    fields.push(`updated_at = NOW()`);
    params.push(id);

    const query = `UPDATE servicio_n2 SET ${fields.join(', ')} WHERE id = $${paramIdx} RETURNING id`;
    const { rows } = await pool.query(query, params);
    return rows[0] || null;
  }

  async setResponsables(id, seccion_id, usuario_id = null) {
    const { rows } = await pool.query(
      `UPDATE servicio_n2
       SET seccion_responsable_id = $1, usuario_responsable_id = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id`,
      [seccion_id, usuario_id, id]
    );
    return rows[0] || null;
  }

  async getResponsables(id) {
    const { rows } = await pool.query(
      `SELECT
        sn2.seccion_responsable_id,
        sec.nombre as seccion_nombre,
        sn2.usuario_responsable_id,
        usr.login as usuario_login,
        usr.email as usuario_email
       FROM servicio_n2 sn2
       LEFT JOIN seccion sec ON sn2.seccion_responsable_id = sec.id
       LEFT JOIN usuario usr ON sn2.usuario_responsable_id = usr.id
       WHERE sn2.id = $1`,
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = new ServicioRepository();
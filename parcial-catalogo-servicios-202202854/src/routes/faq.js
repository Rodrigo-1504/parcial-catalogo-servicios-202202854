const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// FAQ es público (nivel 0: autoservicio sin auth)
router.get('/faq', wrap(async (req, res) => {
  const cond = ['publicado = true'];
  const params = [];
  if (req.query.search) {
    params.push(`%${req.query.search}%`);
    cond.push(`(titulo ILIKE $${params.length} OR contenido ILIKE $${params.length})`);
  }
  if (req.query.categoria) {
    params.push(req.query.categoria);
    cond.push(`categoria = $${params.length}`);
  }
  const { rows } = await pool.query(
    `SELECT id, titulo, contenido, categoria, created_at
       FROM faq_articulo WHERE ${cond.join(' AND ')}
       ORDER BY categoria, titulo`,
    params
  );
  res.json(rows);
}));

router.get('/faq/categorias', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT categoria FROM faq_articulo WHERE publicado = true ORDER BY categoria`
  );
  res.json(rows.map(r => r.categoria));
}));

module.exports = router;
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: process.env.POSTGRES_PORT || 5432,
  database: process.env.POSTGRES_DB || 'catalogo',
  user: process.env.POSTGRES_USER || 'catalogo',
  password: process.env.POSTGRES_PASSWORD || 'catalogo'
});

pool.on('error', (err) => {
  console.error('Error no esperado en pool:', err);
});

module.exports = pool;

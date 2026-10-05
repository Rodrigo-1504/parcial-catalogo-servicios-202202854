const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost',
  port: process.env.DB_PORT || process.env.POSTGRES_PORT || 5432,
  database: process.env.POSTGRES_TEST_DB || process.env.DB_NAME || process.env.POSTGRES_DB || 'catalogo',
  user: process.env.DB_USER || process.env.POSTGRES_USER || 'catalogo',
  password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || 'catalogo'
});

pool.on('error', (err) => {
  console.error('Error no esperado en pool:', err);
});

module.exports = pool;

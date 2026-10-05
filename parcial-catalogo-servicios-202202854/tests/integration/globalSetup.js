const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

module.exports = async function prepareIntegrationDatabase() {
  const database = process.env.POSTGRES_TEST_DB || process.env.POSTGRES_DB || 'catalogo_test';
  if (!database.endsWith('_test')) {
    throw new Error('Se rechazó ejecutar migraciones de prueba fuera de una BD *_test.');
  }

  const pool = new Pool({
    host: process.env.POSTGRES_HOST || 'localhost',
    port: process.env.POSTGRES_PORT || 5432,
    database,
    user: process.env.POSTGRES_USER || 'catalogo',
    password: process.env.POSTGRES_PASSWORD || 'catalogo'
  });

  try {
    const migrationsDirectory = path.join(__dirname, '..', '..', 'migrations');
    const migrations = fs.readdirSync(migrationsDirectory)
      .filter((file) => file.endsWith('.sql'))
      .sort();
    for (const migration of migrations) {
      const sql = fs.readFileSync(path.join(migrationsDirectory, migration), 'utf8');
      await pool.query(sql);
    }
  } finally {
    await pool.end();
  }
};

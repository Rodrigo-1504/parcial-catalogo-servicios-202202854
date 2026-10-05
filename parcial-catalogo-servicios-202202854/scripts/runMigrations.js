const fs = require('fs');
const path = require('path');
const pool = require('../src/config/database');

async function runMigrations() {
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  try {
    for (const file of files) {
      const version = file.split('_')[0];
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      
      const table = await pool.query("SELECT to_regclass('public.schema_migrations') AS name");
      const existing = table.rows[0].name
        ? await pool.query('SELECT id FROM schema_migrations WHERE version = $1', [version])
        : { rows: [] };

      if (existing.rows.length > 0) {
        console.log(`  ⊘ ${file} ya ejecutada`);
        continue;
      }

      console.log(`  ► ${file}`);
      await pool.query(sql);
      
      await pool.query(
        'INSERT INTO schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
        [version, file]
      );
    }
    
    console.log('\n✓ Migraciones completadas');
  } catch (err) {
    console.error('Error en migraciones:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigrations();

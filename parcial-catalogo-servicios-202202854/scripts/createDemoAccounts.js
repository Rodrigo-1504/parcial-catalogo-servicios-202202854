const pool = require('../src/config/database');
const authService = require('../src/services/authService');
const adminLogin = process.env.DEMO_ADMIN_USER || 'admin';
const consultantLogin = process.env.DEMO_CONSUL_USER || 'consultor';

const DEMO_ACCOUNTS = [
  {
    nombre: 'Administrador Demo',
    login: adminLogin,
    email: `${adminLogin}@catalogo.local`,
    password: process.env.DEMO_ADMIN_PASS || process.env.DEMO_ADMIN_PASSWORD || 'Admin#Demo2026',
    rol: 'administrador'
  },
  {
    nombre: 'Consultor Demo',
    login: consultantLogin,
    email: `${consultantLogin}@catalogo.local`,
    password: process.env.DEMO_CONSUL_PASS || process.env.DEMO_CONSULTA_PASSWORD || 'Consulta#Demo2026',
    rol: 'consulta'
  }
];

async function ensurePuestoForDemo() {
  try {
    let result = await pool.query('SELECT id FROM empresa ORDER BY id LIMIT 1');
    if (result.rows.length === 0) {
      result = await pool.query(`INSERT INTO empresa (codigo, nombre)
        VALUES ('DEMO', 'Empresa Demo') RETURNING id`);
    }
    const empresaId = result.rows[0].id;

    const areaResult = await pool.query(
      'SELECT id FROM area WHERE empresa_id = $1 LIMIT 1',
      [empresaId]
    );
    
    let areaId = areaResult.rows[0]?.id;
    if (!areaId) {
      const newArea = await pool.query(
        'INSERT INTO area (empresa_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING id',
        [empresaId, 'DEMO', 'Área Demo']
      );
      areaId = newArea.rows[0].id;
    }

    const deptResult = await pool.query(
      'SELECT id FROM departamento WHERE area_id = $1 LIMIT 1',
      [areaId]
    );
    
    let deptId = deptResult.rows[0]?.id;
    if (!deptId) {
      const newDept = await pool.query(
        'INSERT INTO departamento (area_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING id',
        [areaId, 'DEMO', 'Departamento Demo']
      );
      deptId = newDept.rows[0].id;
    }

    const seccResult = await pool.query(
      'SELECT id FROM seccion WHERE departamento_id = $1 LIMIT 1',
      [deptId]
    );
    
    let seccId = seccResult.rows[0]?.id;
    if (!seccId) {
      const newSecc = await pool.query(
        'INSERT INTO seccion (departamento_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING id',
        [deptId, 'DEMO', 'Sección Demo']
      );
      seccId = newSecc.rows[0].id;
    }

    const puestoResult = await pool.query(
      'SELECT id FROM puesto WHERE seccion_id = $1 LIMIT 1',
      [seccId]
    );
    
    if (!puestoResult.rows[0]) {
      const newPuesto = await pool.query(
        'INSERT INTO puesto (seccion_id, codigo, nombre) VALUES ($1, $2, $3) RETURNING id',
        [seccId, 'DEMO', 'Puesto Demo']
      );
      return newPuesto.rows[0].id;
    }
    
    return puestoResult.rows[0].id;
  } catch (err) {
    console.error('Error preparando puesto:', err.message);
    throw err;
  }
}

async function createDemoAccounts() {
  try {
    console.log('Preparando estructura organizacional...');
    const puestoId = await ensurePuestoForDemo();

    console.log('Creando cuentas demo...');
    for (const account of DEMO_ACCOUNTS) {
      const existing = await pool.query(
        'SELECT id FROM usuario WHERE login = $1 OR email = $2',
        [account.login, account.email]
      );

      if (existing.rows.length > 0) {
        console.log(`  ⊘ ${account.login} ya existe`);
        continue;
      }

      const hash = await authService.hashPassword(account.password);
      await pool.query(
        'INSERT INTO usuario (puesto_id, nombre, login, email, password_hash, rol, estado) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [puestoId, account.nombre, account.login, account.email, hash, account.rol, 'activo']
      );
      console.log(`  ✓ ${account.login} (${account.rol})`);
    }

    console.log('\n✓ Cuentas demo creadas. Ver docs/DEMO_ACCOUNTS.md para credenciales.');
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

createDemoAccounts();

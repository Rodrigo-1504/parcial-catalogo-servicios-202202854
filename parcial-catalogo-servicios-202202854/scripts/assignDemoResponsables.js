const pool = require('../src/config/database');

async function assignDemoResponsibles() {
  const sectionResult = await pool.query(`SELECT s.id AS seccion_id, u.id AS usuario_id
    FROM usuario u
    JOIN puesto p ON p.id = u.puesto_id
    JOIN seccion s ON s.id = p.seccion_id
    WHERE u.login = $1 AND u.estado = 'activo' AND s.estado = 'activo'
    LIMIT 1`, [process.env.DEMO_ADMIN_USER || 'admin']);
  if (!sectionResult.rows[0]) throw new Error('No se encontró sección activa para admin demo');
  const { seccion_id, usuario_id } = sectionResult.rows[0];
  const services = await pool.query(`SELECT id FROM servicio_n2
    WHERE estado = 'activo' ORDER BY codigo LIMIT 3`);
  if (services.rows.length < 3) throw new Error('Se requieren al menos tres servicios N2 activos');
  for (const service of services.rows) {
    await pool.query(`UPDATE servicio_n2 SET seccion_responsable_id = $1,
      usuario_responsable_id = $2 WHERE id = $3`, [seccion_id, usuario_id, service.id]);
  }
  console.log(`Responsables demo asignados a ${services.rows.length} servicios.`);
}

assignDemoResponsibles()
  .catch((err) => {
    console.error('Error asignando responsables demo:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
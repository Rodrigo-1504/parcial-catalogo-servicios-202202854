#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const importService = require('../services/importService');
const pool = require('../config/database');

const filePath = process.argv[2] || path.join(__dirname, '../../data/CatalogoServicios.xlsx');

if (!fs.existsSync(filePath)) {
  console.error(`Error: archivo no encontrado: ${filePath}`);
  process.exit(1);
}

async function run() {
  try {
    console.log(`Importando desde ${filePath}...`);
    const report = await importService.importCatalog(filePath);
    console.log(report);

    // Guardar reporte
    const reportPath = path.join(__dirname, '../../docs/IMPORT_REPORT.md');
    fs.writeFileSync(reportPath, report);
    console.log(`\nReporte guardado en: ${reportPath}`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();

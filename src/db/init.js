// Initializeaza baza de date: creeaza DB-ul, ruleaza schema.sql, apoi populeaza cu date demo.
// Rulare:  npm run db:init
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');

async function init() {
  console.log('Initializare baza de date...');

  // 1) Conexiune fara DB selectat -> creeaza baza de date
  const root = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });
  await root.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await root.query(`USE \`${env.db.database}\``);

  // 2) Ruleaza schema.sql
  console.log('Creare tabele (schema.sql)...');
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await root.query(schema);
  await root.end();

  // 3) Populeaza cu date demo (foloseste pool-ul din config/db.js)
  console.log('Inserare date demo (seed)...');
  const { seed } = require('./seed');
  const { pool } = require('../config/db');
  await seed();
  await pool.end();

  console.log('\nGata! Baza de date "' + env.db.database + '" este pregatita.');
  process.exit(0);
}

init().catch((err) => {
  console.error('Eroare la initializarea bazei de date:');
  console.error(err);
  process.exit(1);
});
